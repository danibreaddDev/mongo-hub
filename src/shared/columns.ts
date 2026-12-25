import type { z } from 'zod'

export const toColumn = (field: string): string =>
  field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

/** Campos de una fila guardada: los del esquema más los que pone la base de datos. */
export const storedFields = (schema: z.ZodObject): string[] => [
  'id',
  ...Object.keys(schema.shape),
  'createdAt',
  'updatedAt'
]

export const toRow = (item: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(item).map(([field, value]) => [toColumn(field), value]))
