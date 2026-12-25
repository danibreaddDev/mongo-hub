import type { SupabaseClient } from '@supabase/supabase-js'
import { storedFields, toColumn, toRow } from '@shared/columns'
import type { CollectionStore, Stored } from '@shared/music'
import type { z } from 'zod'

/** Supabase devuelve como mucho 1000 filas por petición. */
const PAGE_SIZE = 1000

/** CRUD sobre una tabla de Supabase. RLS limita cada consulta a las filas del usuario. */
export function createSupabaseStore<Schema extends z.ZodObject>(
  client: SupabaseClient,
  table: string,
  schema: Schema
): CollectionStore<z.output<Schema> & Stored, z.output<Schema>> {
  type Row = z.output<Schema> & Stored

  const selection = storedFields(schema)
    .map((field) => `${field}:${toColumn(field)}`)
    .join(',')

  return {
    async list() {
      const rows: Row[] = []
      for (;;) {
        const { data } = await client
          .from(table)
          .select(selection)
          .order('created_at', { ascending: false })
          .order('id')
          .range(rows.length, rows.length + PAGE_SIZE - 1)
          .throwOnError()
        rows.push(...(data as unknown as Row[]))
        if (data.length < PAGE_SIZE) return rows
      }
    },
    async create(input) {
      const { data } = await client
        .from(table)
        .insert(toRow(input))
        .select(selection)
        .single()
        .throwOnError()
      return data as unknown as Row
    },
    async update(id, input) {
      const { data } = await client
        .from(table)
        .update(toRow(input))
        .eq('id', id)
        .select(selection)
        .single()
        .throwOnError()
      return data as unknown as Row
    },
    async remove(id) {
      await client.from(table).delete().eq('id', id).throwOnError()
    }
  }
}
