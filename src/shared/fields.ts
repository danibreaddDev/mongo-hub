import { z } from 'zod'

/** Los formularios envían cadenas: las vacías se guardan como null. */
export const blankToNull = (value: unknown): unknown => {
  if (typeof value === 'string') return value.trim() || null
  return value ?? null
}

export const requiredText = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(200, 'Máximo 200 caracteres')

export const optionalText = (max = 200) =>
  z.preprocess(blankToNull, z.string().max(max, `Máximo ${max} caracteres`).nullable())

export const optionalNumber = (min: number, max: number, integer = false) => {
  const message = `Debe ser un número${integer ? ' entero' : ''} entre ${min} y ${max}`
  const number = z.number({ error: message }).min(min, message).max(max, message)
  return z.preprocess(
    (value) => {
      const clean = blankToNull(value)
      return typeof clean === 'string' ? Number(clean.replace(',', '.')) : clean
    },
    (integer ? number.int(message) : number).nullable()
  )
}

export const isoDate = z.iso.date('Indica una fecha válida')
export const optionalDate = z.preprocess(blankToNull, isoDate.nullable())

/** «2026-03-14» → «14/03/2026», como lo piden los formularios. */
export const formatDate = <Value extends string | null>(date: Value): Value =>
  (date && date.split('-').reverse().join('/')) as Value
