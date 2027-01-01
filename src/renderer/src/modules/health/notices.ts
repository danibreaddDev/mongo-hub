import { HealthError, isStarted } from '@shared/health'
import { checkInNotices, type Notice } from '@shared/notices'
import { healthRepository } from './repository'
import { loadToday } from './today'
import { readSession } from './workout-session'

const RECONNECT: Notice = {
  level: 'now',
  title: 'Hoja de Google',
  figure: 'Vuelve a conectarla',
  detail: 'El permiso ha caducado: no se pueden leer tus entrenos ni tus revisiones',
  to: '/salud/diario'
}

/** Ejercicios que se nombran en el aviso. */
const SHOWN_EXERCISES = 3

/** El entrenamiento de hoy, mientras no esté hecho. */
async function workoutNotices(): Promise<Notice[]> {
  const today = await loadToday()
  if (today.kind === 'rest') return []
  if (today.kind === 'no-tab') {
    return [
      {
        level: 'now',
        title: 'Entrenos',
        figure: 'Falta la semana nueva',
        detail: 'La última pestaña ya está usada',
        to: '/salud/entrenos'
      }
    ]
  }
  if (today.kind === 'unreadable') {
    return [
      {
        level: 'now',
        title: 'Entrenos',
        figure: `No se entiende la pestaña ${today.tab}`,
        to: '/salud/diario'
      }
    ]
  }
  const session = readSession()
  const { day } = today
  if (session?.finished || (!session && day.exercises.every(isStarted))) return []
  const names = day.exercises.map(({ name }) => name)
  const more = names.length - SHOWN_EXERCISES
  return [
    {
      level: 'now',
      title: session ? 'Entrenamiento a medias' : 'Hoy toca entrenar',
      figure: day.focus || `${names.length} ejercicios`,
      detail: names.slice(0, SHOWN_EXERCISES).join(' · ') + (more > 0 ? ` y ${more} más` : ''),
      progress: session ? { done: Math.min(session.reached / names.length, 1) } : undefined,
      to: '/salud/diario'
    }
  ]
}

export async function loadHealthNotices(): Promise<Notice[]> {
  const status = await healthRepository.status()
  // Quien no usa la hoja no tiene nada que atender.
  if (status === 'new') return []
  if (status === 'expired') return [RECONNECT]
  try {
    const [workout, checkIns] = await Promise.all([workoutNotices(), healthRepository.checkIns()])
    return [...workout, ...checkInNotices(checkIns)]
  } catch (error) {
    if (error instanceof HealthError && error.code === 'disconnected') return [RECONNECT]
    throw error
  }
}
