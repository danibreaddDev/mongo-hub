import {
  isStarted,
  normalize,
  type CheckInWeek,
  type Exercise,
  type ReviewName,
  type TrainingDay,
  type TrainingWeek
} from './health'

/*
 * Estimación del próximo entrenamiento. Sale de la progresión de cada serie dentro del rango de
 * repeticiones que pide el entrenador; la revisión del lunes solo la frena.
 */

export interface SetResult {
  load: number
  reps: number
}

/** Fuerza estimada: kilos a una repetición (fórmula de Epley). Permite comparar 70 × 6 y 72,5 × 5. */
export const strength = ({ load, reps }: SetResult): number => load * (1 + reps / 30)

/** Series con kilos y repeticiones apuntados; null en las demás, para no mover las siguientes. */
export const setResults = (exercise: Exercise): (SetResult | null)[] =>
  exercise.sets.map(({ load, reps }) =>
    typeof load.value === 'number' &&
    typeof reps.value === 'number' &&
    load.value >= 0 &&
    reps.value > 0
      ? { load: load.value, reps: reps.value }
      : null
  )

/** Rango de una serie en «4-6, 5-7, 8-10». Si hay más series que rangos, vale el último. */
export function repRange(targetReps: string, index: number): [number, number] | null {
  const ranges = [...targetReps.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)].map(
    ([, low, high]): [number, number] => [Number(low), Number(high ?? low)]
  )
  return ranges[index] ?? ranges.at(-1) ?? null
}

// --- Cómo se llega a la semana ---

export type ReadinessLevel = 'good' | 'fair' | 'low'

export interface Readiness {
  /** Lunes de la revisión de la que sale. */
  date: string
  level: ReadinessLevel
  /** Lo que resta, como «Cansancio: mucho». */
  reasons: string[]
}

/** Cuánto resta cada respuesta. Lo que no está aquí no cambia la estimación. */
const PENALTIES: Partial<Record<ReviewName, Record<string, number>>> = {
  fatigue: { MUCHO: 2, MUCHISIMO: 4 },
  sleepQuality: { BAJA: 1, 'MUY BAJA': 2 },
  stress: { ALTO: 1, 'MUY ALTO': 2 },
  performance: { MALO: 1, 'MUY MALO': 2 },
  motivation: { BAJA: 1 }
}
/** Una revisión más antigua ya no dice nada de esta semana. */
const REVIEW_DAYS = 14

/** «6-7» → 6,5. La hoja convierte a veces ese texto en una fecha: entonces no se usa. */
function sleepHours(value: string): number | null {
  const match = /^(\d{1,2}(?:[.,]\d+)?)(?:\s*-\s*(\d{1,2}))?\s*H?$/.exec(value)
  if (!match) return null
  const from = Number(match[1]!.replace(',', '.'))
  return (from + Number(match[2] ?? from)) / 2
}

/** Según la última revisión con respuestas, o null si no hay ninguna reciente. */
export function readiness(weeks: CheckInWeek[], today: string): Readiness | null {
  const oldest = new Date(Date.parse(today) - REVIEW_DAYS * 86_400_000).toISOString().slice(0, 10)
  const week = weeks.findLast(
    ({ date, review }) =>
      date <= today &&
      date > oldest &&
      review &&
      (Object.keys(PENALTIES) as ReviewName[]).some((name) => normalize(review[name].value))
  )
  if (!week?.review) return null
  const { review } = week

  const reasons: string[] = []
  let total = 0
  const subtract = (points: number, label: string, name: ReviewName) => {
    if (points === 0) return
    total += points
    reasons.push(`${label}: ${String(review[name].value).toLowerCase()}`)
  }
  subtract(PENALTIES.fatigue![normalize(review.fatigue.value)] ?? 0, 'Cansancio', 'fatigue')
  const hours = sleepHours(normalize(review.sleepHours.value))
  subtract(hours !== null && hours < 6 ? 1 : 0, 'Horas de sueño', 'sleepHours')
  subtract(
    PENALTIES.sleepQuality![normalize(review.sleepQuality.value)] ?? 0,
    'Calidad del sueño',
    'sleepQuality'
  )
  subtract(PENALTIES.stress![normalize(review.stress.value)] ?? 0, 'Estrés', 'stress')
  const soreness = Number(review.soreness.value)
  subtract(soreness >= 9 ? 2 : soreness >= 7 ? 1 : 0, 'Agujetas', 'soreness')
  subtract(
    PENALTIES.performance![normalize(review.performance.value)] ?? 0,
    'Rendimiento',
    'performance'
  )
  subtract(
    PENALTIES.motivation![normalize(review.motivation.value)] ?? 0,
    'Motivación',
    'motivation'
  )
  return { date: week.date, level: total >= 4 ? 'low' : total >= 2 ? 'fair' : 'good', reasons }
}

// --- Estimación ---

/** Dónde quedó la serie respecto al rango que pide el entrenador. */
export type Position = 'top' | 'within' | 'below'

const positionOf = (reps: number, range: [number, number] | null): Position =>
  !range ? 'within' : reps >= range[1] ? 'top' : reps >= range[0] ? 'within' : 'below'

export interface HistoryPoint {
  tab: string
  sets: (SetResult | null)[]
}

export interface ExerciseForecast {
  exercise: Exercise
  /** De la más antigua a la más reciente; vacío si no se ha hecho nunca ese día. */
  history: HistoryPoint[]
  sets: { last: SetResult | null; next: SetResult | null }[]
  /** Qué cambia en la primera serie con datos. */
  change: 'load' | 'reps' | 'same' | 'unknown'
}

const median = (values: number[]): number | undefined =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]

/** Lo que sueles subir en ese ejercicio: depende de los discos y las máquinas del gimnasio. */
function usualStep(history: HistoryPoint[], load: number): number {
  const steps = history.slice(1).flatMap(({ sets }, position) =>
    sets.flatMap((set, index) => {
      const before = history[position]!.sets[index]
      return set && before && set.load > before.load ? [set.load - before.load] : []
    })
  )
  return median(steps) ?? (load >= 20 ? 2.5 : 1)
}

function nextSet(
  last: SetResult,
  range: [number, number] | null,
  step: number,
  level: ReadinessLevel
): SetResult {
  if (level === 'low') return last
  if (positionOf(last.reps, range) !== 'top') return { ...last, reps: last.reps + 1 }
  if (level === 'fair') return last
  if (last.load > 0) {
    const load = last.load + step
    const reps = Math.min(Math.round(30 * (strength(last) / load - 1)), range![1])
    // Si con ese salto no se llega al rango, antes toca hacer alguna repetición más.
    if (reps >= range![0]) return { load, reps }
  }
  return { ...last, reps: last.reps + 1 }
}

const findDay = (week: TrainingWeek, day: string) => week.days.find((item) => item.day === day)

/** Un ejercicio en cada semana en que se ha hecho ese día. */
function historyOf(weeks: TrainingWeek[], day: string, exercise: Exercise): HistoryPoint[] {
  return weeks.flatMap((week) => {
    const found = findDay(week, day)?.exercises.find(
      ({ name }) => normalize(name) === normalize(exercise.name)
    )
    const sets = found ? setResults(found) : []
    return sets.some(Boolean) ? [{ tab: week.tab, sets }] : []
  })
}

export interface DayForecast {
  /** Pestaña en la que se hará. */
  tab: string
  day: TrainingDay
  exercises: ExerciseForecast[]
}

/** Estimación de cada ejercicio de un día, con lo hecho ese mismo día en las semanas dadas. */
export function forecastExercises(
  weeks: TrainingWeek[],
  day: TrainingDay,
  level: ReadinessLevel
): ExerciseForecast[] {
  return day.exercises.map((exercise): ExerciseForecast => {
    const history = historyOf(weeks, day.day, exercise)
    const last = history.at(-1)
    const sets = exercise.sets.map((_, index) => {
      const result = last?.sets[index] ?? null
      return {
        last: result,
        next:
          result &&
          nextSet(
            result,
            repRange(exercise.targetReps, index),
            usualStep(history, result.load),
            level
          )
      }
    })
    const first = sets.find((set) => set.last && set.next)
    return {
      exercise,
      history,
      sets,
      change: !first
        ? 'unknown'
        : first.next!.load > first.last!.load
          ? 'load'
          : first.next!.reps > first.last!.reps
            ? 'reps'
            : 'same'
    }
  })
}

/**
 * Próxima vez de cada día: la primera semana sin hacer tras la última hecha o, si no hay pestaña
 * preparada, con la misma rutina.
 */
export function forecastDays(weeks: TrainingWeek[], level: ReadinessLevel): DayForecast[] {
  const current = weeks.findLastIndex(({ days }) =>
    days.some((day) => day.exercises.some(isStarted))
  )
  const week = weeks[Math.max(current, 0)]
  if (!week) return []
  const lastDone = week.days.findLastIndex((day) => day.exercises.some(isStarted))
  return week.days.map((shown, position) => {
    // Un día que se ha saltado esta semana ya no se hará en su pestaña.
    const pending = weeks
      .slice(Math.max(current, 0) + (position > lastDone ? 0 : 1))
      .find((item) => findDay(item, shown.day)?.exercises.every((one) => !isStarted(one)))
    const { tab } = pending ?? week
    const day = (pending && findDay(pending, shown.day)) ?? shown
    return {
      tab: pending ? tab : `siguiente a la ${tab}`,
      day,
      exercises: forecastExercises(weeks, day, level)
    }
  })
}

/** Un cambio mayor de una semana a otra no es progreso: se ha cambiado de máquina o de unidades. */
const MAX_CHANGE = 0.4

export type TrackRecord = Record<Position, { met: number; total: number }>

/**
 * Cuántas series han igualado o superado lo que se habría estimado con las semanas anteriores,
 * según dónde había quedado cada una la vez anterior.
 */
export function trackRecord(weeks: TrainingWeek[]): TrackRecord {
  const record: TrackRecord = {
    top: { met: 0, total: 0 },
    within: { met: 0, total: 0 },
    below: { met: 0, total: 0 }
  }
  for (const [position, { days }] of weeks.entries()) {
    const before = weeks.slice(0, position)
    for (const { day, exercises } of days) {
      for (const exercise of exercises) {
        const history = historyOf(before, day, exercise)
        for (const [index, set] of setResults(exercise).entries()) {
          const last = history.at(-1)?.sets[index]
          if (!set?.load || !last?.load) continue
          if (Math.abs(strength(set) / strength(last) - 1) > MAX_CHANGE) continue
          const range = repRange(exercise.targetReps, index)
          const estimate = nextSet(last, range, usualStep(history, last.load), 'good')
          const entry = record[positionOf(last.reps, range)]
          entry.total++
          if (strength(set) >= strength(estimate)) entry.met++
        }
      }
    }
  }
  return record
}
