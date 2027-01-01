import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { storedFields, toColumn } from '@shared/columns'
import { healthCardSchema, identitySchema, recordSchema, vehicleSchema } from '@shared/documents'
import {
  bankMovementSchema,
  budgetSchema,
  subscriptionSchema,
  transactionSchema
} from '@shared/money'
import { albumSchema, eventSchema } from '@shared/music'
import { sealedEntrySchema, vaultKeySchema } from '@shared/vault'
import { afterAll, beforeAll, expect, test } from 'vitest'

const ANA = '00000000-0000-4000-8000-00000000000a'
const LUIS = '00000000-0000-4000-8000-00000000000b'
const db = new PGlite()

/** Ejecuta SQL como lo haría la API de Supabase para ese usuario (null: sin sesión). */
const as = (userId: string | null, sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    return tx.query<Record<string, unknown>>(sql, params)
  })

const addAlbum = (userId: string | null, title: string) =>
  as(
    userId,
    `insert into music_albums (title, artist, format) values ($1, 'X', 'cd') returning *`,
    [title]
  )

beforeAll(async () => {
  // Lo mínimo que Supabase trae de serie y usan las migraciones.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${ANA}'), ('${LUIS}');
    create schema storage;
    grant usage on schema storage to anon, authenticated;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text references storage.buckets, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    create function storage.foldername(name text) returns text[] language sql immutable
      as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  `)
  const dir = resolve(import.meta.dirname, '../supabase/migrations')
  for (const file of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, file), 'utf8'))
})
afterAll(() => db.close())

test('las tablas tienen todos los campos de la app', async () => {
  for (const [table, schema] of [
    ['music_albums', albumSchema],
    ['music_events', eventSchema],
    ['money_transactions', transactionSchema],
    ['money_subscriptions', subscriptionSchema],
    ['money_bank_movements', bankMovementSchema],
    ['money_budgets', budgetSchema],
    ['documents_identities', identitySchema],
    ['documents_vehicles', vehicleSchema],
    ['documents_records', recordSchema],
    ['documents_health_cards', healthCardSchema],
    ['vault_keys', vaultKeySchema],
    ['vault_entries', sealedEntrySchema]
  ] as const) {
    const { rows } = await db.query<{ column_name: string }>(
      'select column_name from information_schema.columns where table_name = $1',
      [table]
    )
    const expected = [...storedFields(schema).map(toColumn), 'user_id']
    expect(rows.map((row) => row.column_name).sort()).toEqual(expected.sort())
  }
})

test('sin sesión no se puede leer ni escribir', async () => {
  await expect(as(null, 'select * from music_albums')).rejects.toThrow('permission denied')
  await expect(as(null, 'select * from music_events')).rejects.toThrow('permission denied')
  await expect(addAlbum(null, 'Intruso')).rejects.toThrow('permission denied')
})

test('cada usuario solo ve y modifica lo suyo', async () => {
  const { rows } = await addAlbum(ANA, 'De Ana')
  const id = rows[0]!.id
  expect(rows[0]!.user_id).toBe(ANA)

  expect((await as(ANA, 'select * from music_albums')).rows).toHaveLength(1)
  expect((await as(LUIS, 'select * from music_albums')).rows).toHaveLength(0)
  const update = `update music_albums set title = 'Robado' where id = $1 returning id`
  expect((await as(LUIS, update, [id])).rows).toHaveLength(0)
  expect((await as(LUIS, 'delete from music_albums returning id')).rows).toHaveLength(0)
  expect((await as(ANA, 'select title from music_albums')).rows).toEqual([{ title: 'De Ana' }])
})

test('nadie puede guardar ni pasar filas a nombre de otro', async () => {
  const insert = `insert into music_events (name, type, date, user_id)
                  values ('Falso', 'concert', '2026-01-01', $1)`
  await expect(as(LUIS, insert, [ANA])).rejects.toThrow('row-level security')
  await as(ANA, insert, [ANA])
  await expect(as(ANA, 'update music_events set user_id = $1', [LUIS])).rejects.toThrow(
    'row-level security'
  )
})

test('los datos de documentación solo los ve su dueño', async () => {
  for (const [table, columns, values] of [
    ['documents_identities', 'number, first_name, last_name', "'00000000T', 'Ana', 'Prueba'"],
    ['documents_vehicles', 'name, type, plate', "'Coche', 'car', '0000BBB'"],
    ['documents_records', 'name, value', "'Dato', '123'"],
    ['documents_health_cards', 'number', "'0000000'"],
    ['vault_entries', 'data', "'cifrado'"]
  ]) {
    await as(ANA, `insert into ${table} (${columns}) values (${values})`)
    expect((await as(ANA, `select * from ${table}`)).rows).toHaveLength(1)
    expect((await as(LUIS, `select * from ${table}`)).rows).toHaveLength(0)
    expect((await as(LUIS, `delete from ${table} returning id`)).rows).toHaveLength(0)
    await expect(as(null, `select * from ${table}`)).rejects.toThrow('permission denied')
    await expect(
      as(LUIS, `insert into ${table} (${columns}, user_id) values (${values}, '${ANA}')`)
    ).rejects.toThrow('row-level security')
  }
})

test('la clave del gestor es única, propia y no se puede borrar', async () => {
  const insert = `insert into vault_keys (salt, iterations, wrapped_key)
                  values ('sal', $1, 'clave') returning id`
  await expect(as(ANA, insert, [1000])).rejects.toThrow('check constraint')
  await as(ANA, insert, [600000])
  await expect(as(ANA, insert, [600000])).rejects.toThrow('unique constraint')
  expect((await as(LUIS, 'select * from vault_keys')).rows).toHaveLength(0)
  await expect(as(null, 'select * from vault_keys')).rejects.toThrow('permission denied')
  await expect(as(ANA, 'delete from vault_keys')).rejects.toThrow('permission denied')
})

test('los datos monetarios solo los ve su dueño', async () => {
  for (const [table, columns, values] of [
    ['money_transactions', 'type, amount, concept, date', "'expense', 12.99, 'Cena', '2026-12-01'"],
    [
      'money_subscriptions',
      'name, amount, cycle, billing_date, account, reminder_days, status',
      "'Música', 10.99, 'monthly', '2026-12-31', 'revolut', 3, 'active'"
    ],
    [
      'money_bank_movements',
      'reference, bank, type, amount, concept, date',
      "'a-0', 'cajamar', 'expense', 12.99, 'Cena', '2026-12-01'"
    ],
    ['money_budgets', 'category, amount', "'Ocio', 50"]
  ]) {
    await as(ANA, `insert into ${table} (${columns}) values (${values})`)
    expect((await as(ANA, `select * from ${table}`)).rows).toHaveLength(1)
    expect((await as(LUIS, `select * from ${table}`)).rows).toHaveLength(0)
    expect((await as(LUIS, `delete from ${table} returning id`)).rows).toHaveLength(0)
    await expect(as(null, `select * from ${table}`)).rejects.toThrow('permission denied')
    await expect(
      as(LUIS, `insert into ${table} (${columns}, user_id) values (${values}, '${ANA}')`)
    ).rejects.toThrow('row-level security')
  }
})

test('un cobro no se puede apuntar dos veces, pero cada usuario tiene los suyos', async () => {
  const insert = `insert into money_transactions (type, amount, concept, date, source)
                  values ('expense', 5, 'Series', '2026-12-10', $1)`
  await as(ANA, insert, ['charge:a:2026-12-10'])
  await expect(as(ANA, insert, ['charge:a:2026-12-10'])).rejects.toThrow('unique constraint')
  await as(LUIS, insert, ['charge:a:2026-12-10'])
  // Los apuntados a mano no tienen origen y se pueden repetir.
  await as(ANA, insert, [null])
  await as(ANA, insert, [null])
})

test('las canciones conservan su orden', async () => {
  const songs = [
    { title: 'Segunda pista', rating: 5 },
    { title: 'Primera pista', rating: null }
  ]
  const insert = `insert into music_albums (title, artist, format, songs)
                  values ('Con top', 'X', 'cd', $1) returning songs`
  expect((await as(ANA, insert, [JSON.stringify(songs)])).rows).toEqual([{ songs }])
  await expect(as(ANA, insert, ['{}'])).rejects.toThrow('check constraint')
})

test('cada usuario solo accede a sus fotos y vídeos', async () => {
  const insert = 'insert into storage.objects (bucket_id, name) values ($1, $2)'
  await as(ANA, insert, ['event-media', `${ANA}/evento/foto.webp`])
  for (const user of [LUIS, null]) {
    await expect(as(user, insert, ['event-media', `${ANA}/evento/otra.webp`])).rejects.toThrow(
      'row-level security'
    )
    expect((await as(user, 'select * from storage.objects')).rows).toHaveLength(0)
  }
  expect((await as(ANA, 'select * from storage.objects')).rows).toHaveLength(1)
  const { rows } = await db.query('select public from storage.buckets')
  expect(rows).toEqual([{ public: false }])
})
