import type { MusicEvent, PhoneFile } from './music'

type EventDates = Pick<MusicEvent, 'date' | 'endDate'>

/** Hasta esta hora, lo del día siguiente al evento aún cuenta: muchos acaban de madrugada. */
const NIGHT_END = '08:00'

/** Fecha del equipo como AAAA-MM-DD, sin pasar por UTC: de madrugada sería el día anterior. */
export const localDate = (now = new Date()): string =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')

const lastDay = (event: EventDates): string => event.endDate ?? event.date

/** La fecha que cae tantos días después, o antes si son negativos. */
export const shiftDay = (date: string, days: number): string => {
  const day = new Date(date)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

export const later = (a: string, b: string): string => (a > b ? a : b)

const nextDay = (date: string): string => shiftDay(date, 1)

/**
 * Un evento está completado cuando ya ha pasado su último día; el de hoy aún es próximo.
 * Los próximos van del más cercano al más lejano y los completados, al revés.
 */
export function splitEvents(
  events: MusicEvent[],
  today = localDate()
): { upcoming: MusicEvent[]; completed: MusicEvent[] } {
  return {
    upcoming: events
      .filter((event) => lastDay(event) >= today)
      .sort((a, b) => a.date.localeCompare(b.date)),
    completed: events
      .filter((event) => lastDay(event) < today)
      .sort((a, b) => b.date.localeCompare(a.date))
  }
}

/** Si una foto o vídeo se hizo durante el evento, incluida la madrugada del último día. */
export function isFromEvent(file: Pick<PhoneFile, 'date' | 'time'>, event: EventDates): boolean {
  if (!file.date || file.date < event.date) return false
  if (file.date <= lastDay(event)) return true
  return file.date === nextDay(lastDay(event)) && !!file.time && file.time < NIGHT_END
}
