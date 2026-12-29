import { localDate } from '@shared/event-dates'

const STORAGE_KEY = 'health-workout'
/** Un entreno puede pasar de medianoche, pero no se retoma el de otro día. */
const MAX_AGE = 12 * 60 * 60 * 1000

/** Entrenamiento en marcha o terminado hoy. Se conserva al cerrar la app. */
export interface WorkoutSession {
  tab: string
  day: string
  /** Ejercicio en el que se está. */
  step: number
  /** El último al que se ha llegado: los siguientes no se han hecho, aunque tengan datos copiados. */
  reached: number
  finished: boolean
  /** Cuándo empezó o, si ha acabado, cuándo se terminó. */
  time: number
}

export function readSession(): WorkoutSession | null {
  const session = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as WorkoutSession | null
  if (!session) return null
  const current = session.finished
    ? localDate(new Date(session.time)) === localDate()
    : Date.now() - session.time < MAX_AGE
  return current ? { ...session, reached: session.reached ?? session.step } : null
}

export function writeSession(session: WorkoutSession | null): void {
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  else localStorage.removeItem(STORAGE_KEY)
}
