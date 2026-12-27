import { localDate } from './event-dates'
import {
  daysBetween,
  formatMoney,
  nextPayment,
  paymentsBetween,
  sumAmounts,
  type Member,
  type MemberShare,
  type Subscription,
  type SubscriptionInput
} from './money'

type Terms = Pick<Subscription, 'billingDate' | 'cycle' | 'status'>

const cents = (value: number): number => Math.round(value * 100) / 100

const shiftDay = (date: string, days: number): string => {
  const day = new Date(date)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

const later = (a: string, b: string): string => (a > b ? a : b)

/** Lo que le ha tocado en cada cobro hasta hoy, lo haya pagado o no. Del más antiguo al último. */
function sharesBy(terms: Terms, member: Member, today: string): MemberShare[] {
  if (terms.status === 'cancelled' || member.share === 0) return member.carried
  const from = member.carriedUntil
    ? later(member.since, shiftDay(member.carriedUntil, 1))
    : member.since
  return [
    ...member.carried,
    ...paymentsBetween(terms, from, today).map((date) => ({ date, amount: member.share }))
  ]
}

/** Lo que debe una persona en una suscripción. Negativo si ha pagado de más. */
export const memberDebt = (terms: Terms, member: Member, today = localDate()): number =>
  cents(sumAmounts(sharesBy(terms, member, today)) - sumAmounts(member.payments))

export interface MemberCharge {
  date: string
  amount: number
  /** Lo que falta por pagar de este cobro. */
  pending: number
}

/**
 * Cobros de una persona, del más reciente al más antiguo. Cada pago va al cobro que indica; lo que
 * sobra y los que no indican ninguno cubren primero lo más antiguo.
 */
export function memberCharges(terms: Terms, member: Member, today = localDate()): MemberCharge[] {
  let rest = sumAmounts(member.payments)
  const charges = sharesBy(terms, member, today).map(({ date, amount }) => {
    const own = sumAmounts(member.payments.filter((payment) => payment.charge === date))
    const used = Math.min(own, amount)
    rest = cents(rest - used)
    return { date, amount, pending: cents(amount - used) }
  })
  for (const charge of charges) {
    const used = Math.min(rest, charge.pending)
    rest = cents(rest - used)
    charge.pending = cents(charge.pending - used)
  }
  return charges.reverse()
}

/** Próximo cobro en el que le toca pagar, o null si ya no participa. El de hoy ya está contado. */
export function nextCharge(
  terms: Terms,
  member: Pick<Member, 'share' | 'since'>,
  today = localDate()
): string | null {
  if (terms.status === 'cancelled' || member.share === 0) return null
  return nextPayment(terms, later(member.since, shiftDay(today, 1)))
}

/**
 * Personas de una suscripción que se va a guardar. Si cambia su parte, el ciclo o el estado, lo
 * acumulado hasta hoy se conserva con las condiciones anteriores. Si se corrige la fecha desde la
 * que paga alguien, su deuda se vuelve a calcular entera.
 */
export function carryDebts(
  previous: Subscription,
  next: SubscriptionInput,
  today = localDate()
): Member[] {
  return next.members.map((member) => {
    const old = previous.members.find((other) => other.id === member.id)
    if (!old) return member
    const recount = previous.status === 'active' && member.since !== old.since
    const base: Member = recount
      ? { ...member, carried: [], carriedUntil: null }
      : { ...member, share: old.share }
    if (
      base.share === member.share &&
      previous.cycle === next.cycle &&
      previous.status === next.status
    ) {
      return base
    }
    // Si estaba cancelada, un cobro de hoy ya es de la nueva etapa.
    const until = previous.status === 'cancelled' ? shiftDay(today, -1) : today
    return {
      ...base,
      share: member.share,
      carried: sharesBy(previous, base, today),
      carriedUntil: later(old.carriedUntil ?? '', until)
    }
  })
}

export interface PersonDebt {
  name: string
  total: number
  items: { subscription: Subscription; member: Member; debt: number }[]
}

const personKey = (name: string): string => name.trim().toLocaleLowerCase('es')

/** Lo que debe cada persona entre todas las suscripciones, de más a menos. Se unen por nombre. */
export function peopleDebts(subscriptions: Subscription[], today = localDate()): PersonDebt[] {
  const people = new Map<string, PersonDebt>()
  for (const subscription of subscriptions) {
    for (const member of subscription.members) {
      const key = personKey(member.name)
      const person = people.get(key) ?? { name: member.name, total: 0, items: [] }
      const debt = memberDebt(subscription, member, today)
      person.items.push({ subscription, member, debt })
      person.total = cents(person.total + debt)
      people.set(key, person)
    }
  }
  return [...people.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name, 'es')
  )
}

/** Suma de lo que deben, sin descontar a quien ha pagado de más. */
export const totalOwed = (subscriptions: Subscription[], today = localDate()): number =>
  sumOwed(peopleDebts(subscriptions, today))

const sumOwed = (people: PersonDebt[]): number =>
  sumAmounts(people.map((person) => ({ amount: Math.max(person.total, 0) })))

/** Texto del aviso, o null si nadie debe nada. */
export function debtSummary(
  people: PersonDebt[]
): { total: number; title: string; detail: string } | null {
  const owing = people.filter((person) => person.total > 0)
  if (owing.length === 0) return null
  const total = sumOwed(owing)
  return {
    total,
    title: `Te deben ${formatMoney(total)} de suscripciones`,
    detail: owing.map((person) => `${person.name}: ${formatMoney(person.total)}`).join(' · ')
  }
}

/** Última notificación de deudas y lo que se debía entonces. */
export interface DebtNotice {
  date: string
  total: number
}

const REPEAT_DAYS = 7

/** Se avisa cuando la deuda aumenta y, si sigue pendiente, cada semana. */
export function nextDebtNotice(
  last: DebtNotice | null,
  total: number,
  today = localDate()
): { due: boolean; notice: DebtNotice | null } {
  if (total <= 0) return { due: false, notice: null }
  const due = !last || total > last.total || daysBetween(last.date, today) >= REPEAT_DAYS
  return { due, notice: { date: due ? today : last!.date, total } }
}
