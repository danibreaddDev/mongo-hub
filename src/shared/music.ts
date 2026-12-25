import { z } from 'zod'

/** Los formularios envían cadenas: las vacías se guardan como null. */
const blankToNull = (value: unknown): unknown => {
  if (typeof value === 'string') return value.trim() || null
  return value ?? null
}

const requiredText = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(200, 'Máximo 200 caracteres')

const optionalText = (max = 200) =>
  z.preprocess(blankToNull, z.string().max(max, `Máximo ${max} caracteres`).nullable())

const optionalNumber = (min: number, max: number, integer = false) => {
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

const isoDate = z.iso.date('Indica una fecha válida')
const optionalDate = z.preprocess(blankToNull, isoDate.nullable())
const optionalCover = z.preprocess(
  blankToNull,
  z.url({ protocol: /^https$/, error: 'Debe ser una dirección https://' }).max(2000).nullable()
)

export const FORMATS = ['vinyl', 'cd', 'digital', 'cassette'] as const
export type Format = (typeof FORMATS)[number]
export const FORMAT_LABELS: Record<Format, string> = {
  vinyl: 'Vinilo',
  cd: 'CD',
  digital: 'Digital',
  cassette: 'Casete'
}

export const EVENT_TYPES = ['concert', 'festival', 'club', 'other'] as const
export type EventType = (typeof EVENT_TYPES)[number]
export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  concert: 'Concierto',
  festival: 'Festival',
  club: 'Sesión',
  other: 'Otro'
}

export const albumSchema = z.object({
  title: requiredText('Escribe el título'),
  artist: requiredText('Escribe el artista'),
  format: z.enum(FORMATS, 'Elige un formato'),
  year: optionalNumber(1860, 2100, true),
  genre: optionalText(),
  label: optionalText(),
  condition: optionalText(),
  purchaseDate: optionalDate,
  price: optionalNumber(0, 1_000_000),
  rating: optionalNumber(1, 5, true),
  coverUrl: optionalCover,
  notes: optionalText(5000)
})

export const eventSchema = z.object({
  name: requiredText('Escribe el nombre del evento'),
  type: z.enum(EVENT_TYPES, 'Elige un tipo'),
  date: isoDate,
  artists: optionalText(1000),
  venue: optionalText(),
  city: optionalText(),
  price: optionalNumber(0, 1_000_000),
  rating: optionalNumber(1, 5, true),
  notes: optionalText(5000)
})

interface Stored {
  id: string
  createdAt: string
  updatedAt: string
}

export type AlbumInput = z.output<typeof albumSchema>
export type Album = AlbumInput & Stored
export type MusicEventInput = z.output<typeof eventSchema>
export type MusicEvent = MusicEventInput & Stored

export interface CollectionStore<Item, Input> {
  list(): Promise<Item[]>
  create(input: Input): Promise<Item>
  update(id: string, input: Input): Promise<Item>
  remove(id: string): Promise<void>
}

/**
 * Contrato de datos del módulo. La interfaz solo conoce esto, así que se puede
 * cambiar SQLite por Supabase sin tocar las pantallas.
 */
export interface MusicRepository {
  albums: CollectionStore<Album, AlbumInput>
  events: CollectionStore<MusicEvent, MusicEventInput>
}
