import { randomUUID } from 'node:crypto'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import type { CollectionStore } from '@shared/music'
import type { z } from 'zod'

type Item<Input> = Input & { id: string; createdAt: string; updatedAt: string }

const toColumn = (field: string): string =>
  field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

/** CRUD sobre una tabla cuyas columnas son los campos del esquema en snake_case. */
export function createSqliteStore<Schema extends z.ZodObject>(
  db: DatabaseSync,
  table: string,
  schema: Schema
): CollectionStore<Item<z.output<Schema>>, z.output<Schema>> {
  type Row = Item<z.output<Schema>>

  const fields = Object.keys(schema.shape)
  const columns = ['id', ...fields, 'createdAt', 'updatedAt']
  const selection = columns.map((field) => `${toColumn(field)} AS "${field}"`).join(', ')

  const valuesOf = (input: unknown): SQLInputValue[] => {
    const parsed = schema.parse(input) as Record<string, SQLInputValue>
    return fields.map((field) => parsed[field] ?? null)
  }

  const get = (id: string): Row => {
    const row = db.prepare(`SELECT ${selection} FROM ${table} WHERE id = ?`).get(id)
    if (!row) throw new Error('El elemento ya no existe')
    return { ...row } as unknown as Row
  }

  return {
    async list() {
      const rows = db.prepare(`SELECT ${selection} FROM ${table} ORDER BY created_at DESC`).all()
      return rows.map((row) => ({ ...row }) as unknown as Row)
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
