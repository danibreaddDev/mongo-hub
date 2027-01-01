import { localDate } from '@shared/event-dates'
import { startsNewWeek, weekdayName, type Training, type TrainingDay } from '@shared/health'
import { healthRepository } from './repository'
import { readSession, writeSession } from './workout-session'

export type Today =
  | { kind: 'rest' }
  /** Hace falta una pestaña nueva para esta semana. */
  | { kind: 'no-tab' }
  /** La pestaña no tiene ningún día con la forma de siempre. */
  | { kind: 'unreadable'; tab: string }
  | { kind: 'workout'; training: Training; day: TrainingDay }

/** La pestaña elegida o, si no, la del entreno en marcha o la semana que toca. */
export async function loadToday(wanted?: string): Promise<Today> {
  const latest = await healthRepository.training()
  const session = readSession()
  const open = async (tab: string, dayName: string): Promise<Today | null> => {
    if (!latest.tabs.includes(tab)) return null
    const training = tab === latest.tab ? latest : await healthRepository.training(tab)
    if (training.days.length === 0) return { kind: 'unreadable', tab }
    const day = training.days.find((item) => item.day === dayName)
    return day ? { kind: 'workout', training, day } : null
  }

  if (session) {
    const current = await open(session.tab, session.day)
    if (current) return current
    // La hoja ya no tiene ese entreno.
    writeSession(null)
  }

  const today = weekdayName(localDate())
  if (wanted !== undefined) return (await open(wanted, today)) ?? { kind: 'rest' }
  if (latest.days.length === 0) return { kind: 'unreadable', tab: latest.tab }
  if (!latest.days.some((item) => item.day === today)) return { kind: 'rest' }
  if (!startsNewWeek(latest.days, today)) return (await open(latest.tab, today))!
  const next = latest.tabs[latest.tabs.indexOf(latest.tab) + 1]
  if (next === undefined) return { kind: 'no-tab' }
  return (await open(next, today)) ?? { kind: 'rest' }
}
