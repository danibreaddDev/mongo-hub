import { bankAccount, bankLabel, PERMIT_WARN_DAYS, type BankStatus } from './bank'
import type { BankData } from './bank-movements'
import { budgetState, monthPlan } from './budgets'
import { debtSummary, peopleDebts } from './debts'
import type { HealthCard, Identity, Vehicle } from './documents'
import { localDate, splitEvents } from './event-dates'
import { formatDate } from './fields'
import { expectedBalance, upcomingThisMonth } from './forecast'
import { CHECK_INS, pendingCheckIns, type CheckIns } from './health'
import {
  ACCOUNT_LABELS,
  daysBetween,
  formatDaysLeft,
  formatMoney,
  paymentReminders,
  remindersByAccount,
  sumAmounts,
  type Budget
} from './money'
import type { MusicEvent } from './music'
import {
  dateItem,
  maintenanceOf,
  nextOilChange,
  OIL_CHANGE,
  type MaintenanceItem
} from './vehicle-maintenance'

/** now: para hoy o con retraso; soon: se acerca; pending: sin fecha, hasta que se haga. */
export type NoticeLevel = 'now' | 'soon' | 'pending'

/** Algo que atender, en la página de inicio. */
export interface Notice {
  level: NoticeLevel
  title: string
  /** El dato que se enseña en grande. */
  figure: string
  detail?: string
  /** Partes de una barra, de 0 a 1: lo que ya va y lo previsto. */
  progress?: { done: number; planned?: number }
  /** Página donde se resuelve. */
  to: string
}

const fraction = (part: number, total: number): number =>
  total > 0 ? Math.min(Math.max(part / total, 0), 1) : 0

const levelOf = ({ left }: MaintenanceItem): NoticeLevel =>
  left !== null && left <= 0 ? 'now' : 'soon'

/** Cambio de aceite, ITV y seguro que tocan o se acercan. */
export function vehicleNotices(vehicles: Vehicle[], today = localDate()): Notice[] {
  const to = '/documentacion/vehiculos'
  return vehicles.flatMap((vehicle) => {
    const notices = maintenanceOf(vehicle, today)
      .filter(({ status }) => status !== 'ok')
      .map(
        (item): Notice => ({
          level: levelOf(item),
          title: `${item.name} · ${vehicle.name}`,
          figure: item.remaining,
          detail: item.due,
          progress:
            item.name === OIL_CHANGE && item.left !== null && vehicle.oilIntervalKm
              ? { done: fraction(vehicle.oilIntervalKm - item.left, vehicle.oilIntervalKm) }
              : undefined,
          to
        })
      )
    // Sin ellos no se puede avisar del aceite.
    if (nextOilChange(vehicle) !== null && vehicle.currentKm === null) {
      notices.push({
        level: 'pending',
        title: `${OIL_CHANGE} · ${vehicle.name}`,
        figure: 'Añade los kilómetros',
        detail: 'Hacen falta para avisarte del cambio de aceite',
        to
      })
    }
    return notices
  })
}

/** Renovar el DNI pide cita, y puede tardar. */
const CARD_DAYS = 90

/** DNI y tarjeta sanitaria que caducan. */
export function cardNotices(
  identity: Pick<Identity, 'expiryDate'> | undefined,
  healthCard: Pick<HealthCard, 'expiryDate'> | undefined,
  today = localDate()
): Notice[] {
  return [
    identity?.expiryDate && dateItem('DNI', identity.expiryDate, today, CARD_DAYS),
    healthCard?.expiryDate &&
      dateItem('Tarjeta sanitaria', healthCard.expiryDate, today, CARD_DAYS)
  ]
    .filter((item) => !!item)
    .filter(({ status }) => status !== 'ok')
    .map((item) => ({
      level: levelOf(item),
      title: `Renovar ${item.name}`,
      figure: item.remaining,
      detail: item.due,
      to: '/documentacion/datos-personales'
    }))
}

/** Límites de gasto, cobros cercanos y lo que te deben. */
export function moneyNotices(data: BankData, budgets: Budget[], today = localDate()): Notice[] {
  const limits = monthPlan(data, budgets, today.slice(0, 7), today).uses.flatMap(
    (use): Notice[] => {
      const state = budgetState(use)
      if (state === 'ok') return []
      const { budget, spent, planned, left } = use
      const over = state === 'over'
      const total = Math.max(budget.amount, spent + planned)
      return [
        {
          level: over ? 'now' : 'soon',
          title: `Límite de ${budget.category}`,
          figure: over ? `Te pasas ${formatMoney(-left)}` : `Te quedan ${formatMoney(left)}`,
          detail:
            `Llevas ${formatMoney(spent)} de ${formatMoney(budget.amount)}` +
            (planned > 0 ? ` y faltan por llegar ${formatMoney(planned)}` : ''),
          progress: { done: fraction(spent, total), planned: fraction(planned, total) },
          to: '/monetario/limites'
        }
      ]
    }
  )
  const charges = remindersByAccount(paymentReminders(data.subscriptions, today)).map(
    ({ account, detail, reminders }): Notice => ({
      level: reminders[0]!.daysLeft <= 1 ? 'now' : 'soon',
      title:
        account === 'revolut' ? 'Ten listo en Revolut' : `Próximos cobros · ${ACCOUNT_LABELS[account]}`,
      figure: formatMoney(sumAmounts(reminders.map(({ subscription }) => subscription))),
      detail,
      to: '/monetario/suscripciones'
    })
  )
  const debts = debtSummary(peopleDebts(data.subscriptions, data.transactions, today))
  return [
    ...limits,
    ...charges,
    ...(debts
      ? [
          {
            level: 'pending' as const,
            title: 'Te deben',
            figure: formatMoney(debts.total),
            detail: debts.detail,
            to: '/monetario/deudas'
          }
        ]
      : [])
  ]
}

/** Permisos de los bancos que caducan y cuentas que se quedan sin dinero. */
export function bankNotices(
  { connections }: BankStatus,
  data: BankData,
  today = localDate()
): Notice[] {
  const to = '/monetario/resumen'
  const upcoming = upcomingThisMonth(data, today)
  return connections.flatMap(({ bank, accounts, expired, validUntil }): Notice[] => {
    const label = bankLabel(bank)
    const until = localDate(new Date(validUntil))
    if (expired || until < today) {
      return [
        {
          level: 'now',
          title: `Permiso de ${label}`,
          figure: 'Ha caducado',
          detail: 'Renuévalo para que lleguen movimientos nuevos',
          to
        }
      ]
    }
    const notices: Notice[] = accounts.flatMap(({ balance, ending }): Notice[] => {
      if (balance === null) return []
      if (balance < 0) {
        const account = ending ? `${label} ···${ending}` : label
        return [
          { level: 'now', title: `${account} está en negativo`, figure: formatMoney(balance), to }
        ]
      }
      // Si hay varias en el mismo banco, no se sabe en cuál caerá lo previsto.
      if (accounts.length > 1) return []
      const expected = expectedBalance(balance, upcoming, bankAccount(bank))
      if (expected >= 0) return []
      return [
        {
          level: 'soon',
          title: `No llega a fin de mes · ${label}`,
          figure: `Faltarán unos ${formatMoney(-expected)}`,
          detail: `Hay ${formatMoney(balance)} y no llega para lo previsto`,
          to
        }
      ]
    })
    if (daysBetween(today, until) <= PERMIT_WARN_DAYS) {
      notices.push({
        level: 'soon',
        title: `Permiso de ${label}`,
        figure: `Caduca ${formatDaysLeft(daysBetween(today, until))}`,
        detail: `El ${formatDate(until)}. Renuévalo para seguir recibiendo movimientos`,
        to
      })
    }
    return notices
  })
}

/** Revisiones de los lunes sin rellenar. */
export const checkInNotices = (checkIns: CheckIns, today = localDate()): Notice[] =>
  pendingCheckIns(checkIns, today).map(({ week, kinds }) => ({
    level: week.date === today ? 'now' : 'pending',
    title: `Revisión del lunes ${formatDate(week.date)}`,
    figure: 'Sin rellenar',
    detail: kinds.map((kind) => CHECK_INS[kind].label).join(' · '),
    to: `/salud/${CHECK_INS[kinds[0]!].page}?semana=${week.week}`
  }))

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** Días de antelación con los que se recuerda un evento. */
const EVENT_DAYS = 7

/** Eventos en marcha o de los próximos días. */
export const eventNotices = (events: MusicEvent[], today = localDate()): Notice[] =>
  splitEvents(events, today).upcoming.flatMap((event): Notice[] => {
    const days = Math.max(daysBetween(today, event.date), 0)
    if (days > EVENT_DAYS) return []
    return [
      {
        level: days === 0 ? 'now' : 'soon',
        title: event.name,
        figure: capitalize(formatDaysLeft(days)),
        detail: [event.venue, event.city].filter(Boolean).join(' · ') || undefined,
        to: `/musica/eventos/${event.id}`
      }
    ]
  })
