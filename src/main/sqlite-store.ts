import { randomUUID } from 'node:crypto'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { storedFields, toColumn } from '@shared/columns'
import type { CollectionStore, Stored } from '@shared/music'
import type { z } from 'zod'

/**
 * CRUD sobre una tabla cuyas columnas son los campos del esquema en snake_case.
 * Los campos de `jsonFields` se guardan como texto JSON.
 */
export function createSqliteStore<Schema extends z.ZodObject>(
  db: DatabaseSync,
  table: string,
  schema: Schema,
  jsonFields: (keyof z.output<Schema> & string)[] = []
): CollectionStore<z.output<Schema> & Stored, z.output<Schema>> {
  type Row = z.output<Schema> & Stored

  const fields = Object.keys(schema.shape)
  const columns = storedFields(schema)
  const selection = columns.map((field) => `${toColumn(field)} AS "${field}"`).join(', ')

  const valuesOf = (input: unknown): SQLInputValue[] => {
    const parsed = schema.parse(input) as Record<string, SQLInputValue>
    for (const field of jsonFields) parsed[field] = JSON.stringify(parsed[field])
    return fields.map((field) => parsed[field] ?? null)
  }

  const toItem = (row: Record<string, unknown>): Row => {
    const item = { ...row }
    for (const field of jsonFields) item[field] = JSON.parse(String(item[field]))
    return item as Row
  }

  const get = (id: string): Row => {
    const row = db.prepare(`SELECT ${selection} FROM ${table} WHERE id = ?`).get(id)
    if (!row) throw new Error('El elemento ya no existe')
    return toItem(row)
  }

  return {
    async list() {
      const rows = db.prepare(`SELECT ${selection} FROM ${table} ORDER BY created_at DESC`).all()
      return rows.map(toItem)
    },
    async create(input) {
      const id = randomUUID()
      const now = new Date().toISOString()
      db.prepare(
        `INSERT INTO ${table} (${columns.map(toColumn).join(', ')})
         VALUES (${columns.map(() => '?').join(', ')})`
      ).run(id, ...valuesOf(input), now, now)
      return get(id)
    },
    async update(id, input) {
      const assignments = [...fields, 'updatedAt'].map((field) => `${toColumn(field)} = ?`)
      db.prepare(`UPDATE ${table} SET ${assignments.join(', ')} WHERE id = ?`).run(
        ...valuesOf(input),
        new Date().toISOString(),
        id
      )
      return get(id)
    },
    async remove(id) {
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id)
    }
  }
}
