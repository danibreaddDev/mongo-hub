import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { albumSchema, eventSchema } from '@shared/music'
import { afterEach, expect, test } from 'vitest'
import { openDatabase } from '../src/main/database'
import { createSqliteStore } from '../src/main/sqlite-store'

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

const album = albumSchema.parse({
  title: ' Blue Train ',
  artist: 'John Coltrane',
  format: 'vinyl',
  year: '1958',
  price: '24,90',
  purchaseDate: '2026-03-14',
  genre: ''
})

test('el formulario se convierte en datos limpios', () => {
  expect(album).toMatchObject({ title: 'Blue Train', year: 1958, price: 24.9, genre: null })
})

test('rechaza datos no válidos', () => {
  const valid = { title: 'A', artist: 'B', format: 'cd' }
  expect(albumSchema.safeParse(valid).success).toBe(true)
  for (const wrong of [
    { title: '  ' },
    { format: 'dvd' },
    { year: 'abc' },
    { rating: '6' },
    { coverUrl: 'javascript:alert(1)' }
  ]) {
    expect(albumSchema.safeParse({ ...valid, ...wrong }).success).toBe(false)
  }
  const badDate = { name: 'A', type: 'concert', date: '2026-02-31' }
  expect(eventSchema.safeParse(badDate).success).toBe(false)
})

test('crea, edita y elimina discos', async () => {
  const db = openDatabase(':memory:')
  cleanups.push(() => db.close())
  const store = createSqliteStore(db, 'music_albums', albumSchema)

  const created = await store.create(album)
  expect(created).toMatchObject(album)

  const updated = await store.update(created.id, { ...album, rating: 5 })
  expect(updated).toMatchObject({ id: created.id, rating: 5, createdAt: created.createdAt })

  await store.remove(created.id)
  expect(await store.list()).toEqual([])
  await expect(store.update(created.id, album)).rejects.toThrow('ya no existe')
})

test('los eventos siguen ahí al reabrir la base de datos', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mongo-hub-'))
  cleanups.push(() => rmSync(dir, { recursive: true }))
  const path = join(dir, 'test.db')

  const first = openDatabase(path)
  const event = eventSchema.parse({ name: 'Primavera Sound', type: 'festival', date: '2026-06-04' })
  await createSqliteStore(first, 'music_events', eventSchema).create(event)
  first.close()

  const second = openDatabase(path)
  cleanups.push(() => second.close())
  expect(await createSqliteStore(second, 'music_events', eventSchema).list()).toMatchObject([event])
})
