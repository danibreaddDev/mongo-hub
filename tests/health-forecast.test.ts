import { describe, expect, it } from 'vitest'
import type { CellValue, CheckInWeek, Exercise, ReviewName, TrainingWeek } from '@shared/health'
import { reviewFields } from '@shared/health'
import { forecastDays, readiness, repRange, trackRecord } from '@shared/health-forecast'

type Sets = [CellValue, CellValue][]

const exercise = (name: string, sets: Sets, targetReps = '4-6, 6-8'): Exercise => ({
  name,
  technique: '',
  instructions: '',
  rest: '',
  targetSets: String(sets.length),
  targetReps,
  intensity: '',
  coachNotes: '',
  previous: [],
  sets: sets.map(([load, reps], index) => ({
    load: { cell: `I${index}`, key: '', value: load },
    reps: { cell: `J${index}`, key: '', value: reps }
  })),
  notes: { cell: 'T1', key: '', value: null }
})

const week = (tab: string, monday: Sets, tuesday: Sets = [[null, null]]): TrainingWeek => ({
  tab,
  days: [
    { day: 'LUNES', focus: '', exercises: [exercise('BANCA', monday)] },
    { day: 'MARTES', focus: '', exercises: [exercise('REMO', tuesday)] }
  ]
})
const EMPTY: Sets = [
  [null, null],
  [null, null]
]

const review = (date: string, answers: Partial<Record<ReviewName, CellValue>>): CheckInWeek => ({
  week: 1,
  date,
  review: Object.fromEntries(
    reviewFields.map(([name]) => [name, { cell: '', key: '', value: answers[name] ?? null }])
  ) as CheckInWeek['review']
})

const bench = (weeks: TrainingWeek[], level: 'good' | 'fair' | 'low' = 'good') =>
  forecastDays(weeks, level)[0]!

describe('estimación del próximo entrenamiento', () => {
  it('lee los rangos de repeticiones y repite el último', () => {
    expect(repRange('4-6, 5-7, 8-10', 1)).toEqual([5, 7])
    expect(repRange('4-6, 5-7', 3)).toEqual([5, 7])
    expect(repRange('6-10 (REPES COMPLETAS)', 0)).toEqual([6, 10])
    expect(repRange('12', 0)).toEqual([12, 12])
    expect(repRange('AL FALLO', 0)).toBeNull()
  })

  it('sube repeticiones dentro del rango y kilos al llegar al tope', () => {
    const { exercises, tab } = bench([
      week('1', [
        [70, 6],
        [60, 7]
      ]),
      week('2', EMPTY)
    ])
    expect(tab).toBe('2')
    expect(exercises[0]!.sets.map(({ next }) => next)).toEqual([
      { load: 72.5, reps: 5 },
      { load: 60, reps: 8 }
    ])
    expect(exercises[0]!.change).toBe('load')
  })

  it('sube lo que se suele subir en ese ejercicio', () => {
    const { exercises } = bench([week('1', [[95, 6]]), week('2', [[100, 6]]), week('3', EMPTY)])
    expect(exercises[0]!.sets[0]!.next).toEqual({ load: 105, reps: 4 })
  })

  it('no sube kilos si con ese salto no se llega al rango', () => {
    const { exercises } = bench([week('1', [[10, 6]]), week('2', [[14, 6]]), week('3', EMPTY)])
    expect(exercises[0]!.sets[0]!.next).toEqual({ load: 14, reps: 7 })
  })

  it('no propone kilos en los ejercicios con el peso del cuerpo', () => {
    const { exercises } = bench([week('1', [[0, 6]]), week('2', EMPTY)])
    expect(exercises[0]!.sets[0]!.next).toEqual({ load: 0, reps: 7 })
  })

  it('con cansancio no sube kilos, y con mucho repite', () => {
    const weeks = [
      week('1', [
        [70, 6],
        [60, 7]
      ]),
      week('2', EMPTY)
    ]
    expect(bench(weeks, 'fair').exercises[0]!.sets.map(({ next }) => next)).toEqual([
      { load: 70, reps: 6 },
      { load: 60, reps: 8 }
    ])
    expect(bench(weeks, 'low').exercises[0]!.sets.map(({ next }) => next)).toEqual([
      { load: 70, reps: 6 },
      { load: 60, reps: 7 }
    ])
  })

  it('usa la última vez que se hizo aunque se saltara una semana, y no inventa sin datos', () => {
    const [monday, tuesday] = forecastDays(
      [week('1', [[70, 5]]), week('2', EMPTY, [['x', null]]), week('3', EMPTY)],
      'good'
    )
    expect(monday!.exercises[0]!.history.map(({ tab }) => tab)).toEqual(['1'])
    expect(tuesday!.exercises[0]!.change).toBe('unknown')
  })

  it('pone cada día en su pestaña: lo pendiente en la actual y lo hecho en la siguiente', () => {
    const [monday, tuesday] = forecastDays([week('1', [[70, 5]]), week('2', EMPTY)], 'good')
    expect([monday!.tab, tuesday!.tab]).toEqual(['2', '1'])
    // El lunes que se saltó ya no se hará en la 1, y sin pestaña nueva se avisa.
    const skipped = forecastDays([week('1', EMPTY, [[40, 5]])], 'good')
    expect(skipped[0]!.tab).toBe('siguiente a la 1')
    expect(forecastDays([], 'good')).toEqual([])
  })

  it('compara lo hecho con lo que se habría estimado, sin los cambios de máquina', () => {
    const record = trackRecord([
      week('1', [[70, 5]]),
      week('2', [[70, 6]]),
      week('3', [[72.5, 5]]),
      week('4', [[72.5, 5]]),
      week('5', [[20, 5]])
    ])
    expect(record.within).toEqual({ met: 1, total: 2 })
    expect(record.top).toEqual({ met: 1, total: 1 })
  })
})

describe('cómo se llega a la semana', () => {
  const rested = { fatigue: 'POCO', stress: 'BAJO', sleepQuality: 'ALTA', sleepHours: '7-8' }

  it('va de bien a muy cansado según lo que se apunta', () => {
    expect(readiness([review('2026-12-28', rested)], '2026-12-29')).toMatchObject({
      level: 'good',
      reasons: []
    })
    const tired = { ...rested, sleepHours: '5', sleepQuality: 'BAJA' }
    expect(readiness([review('2026-12-28', tired)], '2026-12-29')).toMatchObject({
      level: 'fair',
      reasons: ['Horas de sueño: 5', 'Calidad del sueño: baja']
    })
    const worn = { ...rested, fatigue: 'MUCHÍSIMO' }
    expect(readiness([review('2026-12-28', worn)], '2026-12-29')?.level).toBe('low')
  })

  it('usa la última rellena, si es reciente, y no lee como horas una fecha', () => {
    const weeks = [review('2026-12-21', rested), review('2026-12-28', {})]
    expect(readiness(weeks, '2026-12-29')?.date).toBe('2026-12-21')
    expect(readiness(weeks, '2027-01-05')).toBeNull()
    const dated = { ...rested, sleepHours: '6/7/2026' }
    expect(readiness([review('2026-12-28', dated)], '2026-12-29')?.level).toBe('good')
  })
})
