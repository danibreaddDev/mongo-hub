import { captureDate } from '@shared/capture-date'
import { isFromEvent, localDate, splitEvents } from '@shared/event-dates'
import type { MusicEvent } from '@shared/music'
import { expect, test } from 'vitest'

test('separa y ordena los eventos según haya pasado su día', () => {
  const events = ['2026-12-24', '2027-07-10', '2026-12-25', '2025-06-01', '2026-12-26'].map(
    (date) => ({ date }) as MusicEvent
  )
  const { upcoming, completed } = splitEvents(events, '2026-12-25')
  expect(upcoming.map((event) => event.date)).toEqual(['2026-12-25', '2026-12-26', '2027-07-10'])
  expect(completed.map((event) => event.date)).toEqual(['2026-12-24', '2025-06-01'])
})

test('usa el día del equipo, también de madrugada', () => {
  expect(localDate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
  expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
})

test('un festival sigue siendo próximo hasta que pasa su último día', () => {
  const festival = { date: '2026-07-08', endDate: '2026-07-11' } as MusicEvent
  expect(splitEvents([festival], '2026-07-11').upcoming).toHaveLength(1)
  expect(splitEvents([festival], '2026-07-12').completed).toHaveLength(1)
})

test('reconoce lo que se hizo durante el evento, con su madrugada', () => {
  const festival = { date: '2026-07-30', endDate: '2026-07-31' }
  const from = (date: string | null, time: string | null = '20:00') =>
    isFromEvent({ date, time }, festival)
  expect([from('2026-07-30'), from('2026-07-31'), from('2026-08-01', '03:10')]).toEqual([true, true, true])
  expect([from('2026-07-29'), from('2026-08-01'), from('2026-08-01', null), from(null)]).toEqual([
    false, false, false, false
  ])
  expect(isFromEvent({ date: '2026-07-31', time: '20:00' }, { ...festival, endDate: null })).toBe(false)
})

test('la fecha del nombre manda sobre la del archivo', () => {
  const modified = '2026-09-01T10:20:30'
  expect(captureDate('IMG_20260710_223015.jpg', modified)).toEqual({ date: '2026-07-10', time: '22:30' })
  expect(captureDate('IMG-20260710-WA0012.jpg', modified)).toEqual({ date: '2026-07-10', time: null })
  expect(captureDate('IMG_4821.HEIC', modified)).toEqual({ date: '2026-09-01', time: '10:20' })
  expect(captureDate('IMG_4821.HEIC', null)).toEqual({ date: null, time: null })
})
