import { memberCharges, uncoveredPayments } from './debts'
import { later, localDate, shiftDay } from './event-dates'
import {
  nextPayment,
  paymentsBetween,
  type BillingCycle,
  type DebtPayment,
  type Member,
  type MoneyRepository,
  type Subscription,
  type SubscriptionStatus,
  type Transaction,
  type TransactionInput
} from './money'

export const CATEGORY = 'Suscripciones'

const NO_REPEAT = { repeat: null, repeatFrom: null, repeatAmount: null, repeatAmounts: {} }

/** Lo que solo se rellena a mano. */
const AUTOMATIC = { ...NO_REPEAT, debtor: null, debtAmount: null, notes: null }

/**
 * Desde cuándo se apuntan los cobros al guardar una suscripción. Las nuevas y las reactivadas
 * empiezan hoy, sin rellenar lo anterior.
 */
export function recordingStart(
  previous?: Pick<Subscription, 'status' | 'recordedUntil'>,
  status: SubscriptionStatus = 'active',
  today = localDate()
): string | null {
  const yesterday = shiftDay(today, -1)
  if (!previous) return yesterday
  const reactivated = previous.status === 'cancelled' && status === 'active'
  return reactivated ? later(previous.recordedUntil ?? '', yesterday) : previous.recordedUntil
}

const chargeSource = (subscriptionId: string, date: string): string =>
  `charge:${subscriptionId}:${date}`
export const shareSource = (subscriptionId: string, memberId: string, date: string): string =>
  `share:${subscriptionId}:${memberId}:${date}`

/** Ingreso de lo que le toca a una persona en un cobro, lo haya pagado ya o no. */
const shareIncome = (
  subscription: Subscription,
  member: Member,
  { date, amount }: { date: string; amount: number }
): TransactionInput => ({
  type: 'income',
  amount,
  concept: `${member.name}: ${subscription.name}`.slice(0, 200),
  date,
  category: CATEGORY,
  source: shareSource(subscription.id, member.id, date),
  ...AUTOMATIC
})

/** Gastos de los cobros entre dos días, por su importe completo. */
export const chargesBetween = (
  subscription: Subscription,
  from: string,
  to: string
): TransactionInput[] =>
  subscription.status === 'cancelled'
    ? []
    : paymentsBetween(subscription, later(from, subscription.billingDate), to).map((date) => ({
        type: 'expense',
        amount: subscription.amount,
        concept: subscription.name,
        date,
        category: CATEGORY,
        source: chargeSource(subscription.id, date),
        ...AUTOMATIC
      }))

/** Los cobros que aún no se han apuntado. */
export function pendingCharges(
  subscription: Subscription,
  today = localDate()
): TransactionInput[] {
  const from = subscription.recordedUntil ? shiftDay(subscription.recordedUntil, 1) : today
  return chargesBetween(subscription, from, today)
}

/**
 * Los cobros que faltan por llegar en un mes («2026-12») y lo que le toca a cada persona. No se
 * guardan: se apuntan ese día.
 */
export const plannedCharges = (
  subscription: Subscription,
  month: string,
  today = localDate()
): TransactionInput[] =>
  chargesBetween(
    subscription,
    later(`${month}-01`, shiftDay(today, 1)),
    `${month}-31`
  ).flatMap((charge) => [
    charge,
    ...subscription.members
      .filter(
        ({ share, since, carriedUntil }) =>
          share > 0 && since <= charge.date && (carriedUntil ?? '') < charge.date
      )
      .map((member) =>
        shareIncome(subscription, member, { date: charge.date, amount: member.share })
      )
  ])

/** Si lo que le toca a una persona en un cobro ya cuenta como ingreso. */
export const isCovered = (
  transactions: Transaction[],
  subscriptionId: string,
  memberId: string
): ((date: string) => boolean) => {
  const sources = new Set(transactions.map(({ source }) => source))
  return (date) => sources.has(shareSource(subscriptionId, memberId, date))
}

/** Lo que falta por pagar de cada ingreso de una suscripción compartida, por su origen. */
export const pendingShares = (
  subscriptions: Subscription[],
  today = localDate()
): Map<string, number> =>
  new Map(
    subscriptions.flatMap((subscription) =>
      subscription.members.flatMap((member) =>
        memberCharges(subscription, member, today).map(
          ({ date, pending }) => [shareSource(subscription.id, member.id, date), pending] as const
        )
      )
    )
  )

/** Los ingresos que salieron de un cobro, para quitarlos con él. */
export const sharesOfCharge = (
  charge: Transaction,
  transactions: Transaction[]
): Transaction[] => {
  const [kind, id, date] = charge.source?.split(':') ?? []
  if (kind !== 'charge') return []
  return transactions.filter(
    ({ source }) => source?.startsWith(`share:${id}:`) && source.endsWith(`:${date}`)
  )
}

/** Si un ingreso sigue saliendo de su suscripción: al borrarlo, volvería a aparecer. */
export const isShareDue = (
  { source }: Transaction,
  transactions: Transaction[],
  subscriptions: Subscription[]
): boolean => {
  const [kind, id = '', , date = ''] = source?.split(':') ?? []
  return (
    kind === 'share' &&
    pendingShares(subscriptions).has(source!) &&
    transactions.some((item) => item.source === chargeSource(id, date))
  )
}

/**
 * Ingreso de un pago por cobros que no contaban ya como ingreso, o null si el pago es anterior a que
 * se apuntaran.
 */
export const paymentIncome = (
  subscription: Pick<Subscription, 'name'>,
  member: Pick<Member, 'name'>,
  payment: DebtPayment
): TransactionInput | null =>
  payment.id
    ? {
        type: 'income',
        amount: payment.amount,
        concept: `${member.name}: ${subscription.name}`.slice(0, 200),
        date: payment.date,
        category: CATEGORY,
        source: `payment:${payment.id}`,
        ...AUTOMATIC
      }
    : null

/**
 * Guarda un pago nuevo o, con su posición, uno editado. Lo que ya entró como ingreso el día del
 * cobro no se apunta otra vez. El ingreso va antes: si algo falla, reintentar completa lo que falte.
 */
export async function savePayment(
  repository: MoneyRepository,
  subscription: Subscription,
  member: Member,
  payment: DebtPayment,
  index?: number
): Promise<Subscription> {
  const payments = (
    index === undefined ? [...member.payments, payment] : member.payments.with(index, payment)
  ).toSorted((a, b) => b.date.localeCompare(a.date))
  const transactions = await repository.transactions.list()
  const amount =
    uncoveredPayments(
      subscription,
      { ...member, payments },
      isCovered(transactions, subscription.id, member.id)
    ).get(payment.id ?? '') ?? 0
  const income = paymentIncome(subscription, member, { ...payment, amount })
  if (income) {
    const saved = transactions.find((item) => item.source === income.source)
    if (saved && amount > 0) {
      const { id, createdAt: _created, updatedAt: _updated, ...rest } = saved
      await repository.transactions.update(id, { ...rest, amount, date: income.date })
    } else if (saved) {
      await repository.transactions.remove(saved.id)
    } else if (amount > 0) {
      await repository.transactions.create(income)
    }
  }
  return savePayments(repository, subscription, member, payments)
}

export function savePayments(
  repository: MoneyRepository,
  subscription: Subscription,
  member: Member,
  payments: DebtPayment[]
): Promise<Subscription> {
  const { id, createdAt: _created, updatedAt: _updated, ...input } = subscription
  return repository.subscriptions.update(id, {
    ...input,
    members: input.members.map((other) => (other.id === member.id ? { ...other, payments } : other))
  })
}

/** Ingreso de lo que paga una persona por un gasto que te debía. */
export const debtIncome = (expense: Transaction, payment: DebtPayment): TransactionInput => ({
  type: 'income',
  amount: payment.amount,
  concept: `${expense.debtor}: ${expense.concept}`.slice(0, 200),
  date: payment.date,
  category: expense.category,
  source: `debt:${expense.id}:${payment.id}`,
  ...AUTOMATIC
})

/** Los cobros de suscripciones y lo que te pagan los demás no se repiten ni se deben por su cuenta. */
export const isManual = (transaction?: Pick<Transaction, 'source'>): boolean =>
  !/^(charge|share|payment|debt):/.test(transaction?.source ?? '')

export type Repeated = Transaction & { repeat: BillingCycle }
export const isRepeated = (transaction: Transaction): transaction is Repeated =>
  transaction.repeat !== null

const billingOf = ({ repeat, repeatFrom, date }: Repeated) => ({
  cycle: repeat,
  billingDate: repeatFrom ?? date
})

const nextRepeat = (transaction: Repeated): string =>
  nextPayment(billingOf(transaction), shiftDay(transaction.date, 1))

/** El importe de las veces que no tienen uno propio. */
export const usualAmount = ({
  repeatAmount,
  amount
}: Pick<Transaction, 'repeatAmount' | 'amount'>): number => repeatAmount ?? amount

/** El mes, para que el importe siga siendo suyo si cambia el día; cada semana, la fecha. */
export const repeatKey = (cycle: BillingCycle, date: string): string =>
  cycle === 'weekly' ? date : date.slice(0, 7)

type RepeatFields = Pick<Transaction, 'repeatFrom' | 'repeatAmount' | 'repeatAmounts'>

/**
 * Cómo se sigue repitiendo un movimiento después de editarlo. Si cambia la fecha, se cuenta desde la
 * nueva; si cambia el ciclo, se olvidan los importes distintos.
 */
export function repeatAfterEdit(
  previous: Pick<Transaction, 'date' | 'repeat'> & RepeatFields,
  next: Pick<TransactionInput, 'date' | 'repeat'>
): RepeatFields {
  if (previous.repeat !== next.repeat) {
    return { repeatFrom: null, repeatAmount: null, repeatAmounts: {} }
  }
  const { repeatFrom, repeatAmount, repeatAmounts } = previous
  return {
    repeatFrom: previous.date === next.date ? repeatFrom : null,
    repeatAmount,
    repeatAmounts
  }
}

/** Las repeticiones de un movimiento que faltan por llegar en un mes. No se guardan. */
export function plannedRepeats(
  transaction: Transaction,
  month: string,
  today = localDate()
): Transaction[] {
  if (!isRepeated(transaction)) return []
  const from = later(`${month}-01`, shiftDay(later(today, transaction.date), 1))
  return paymentsBetween(billingOf(transaction), from, `${month}-31`).map((date) => ({
    ...transaction,
    date,
    amount:
      transaction.repeatAmounts[repeatKey(transaction.repeat, date)] ?? usualAmount(transaction)
  }))
}

/** Apunta las repeticiones que hayan llegado, copiando la última con el importe que toque. */
async function recordRepeats(
  { transactions: store }: MoneyRepository,
  transactions: Transaction[],
  today: string
): Promise<void> {
  const isDue = (item: Transaction): item is Repeated =>
    isRepeated(item) && nextRepeat(item) <= today
  let current: Repeated | undefined
  while ((current = transactions.find(isDue))) {
    const { id, createdAt: _created, updatedAt: _updated, ...input } = current
    const source = `repeat:${id}`
    // Ya está si la vez anterior se cortó antes de quitarle la repetición al anterior.
    if (!transactions.some((item) => item.source === source)) {
      const date = nextRepeat(current)
      const { [repeatKey(current.repeat, date)]: own, ...repeatAmounts } = input.repeatAmounts
      const usual = usualAmount(current)
      const amount = own ?? usual
      const next = await store.create({
        ...input,
        date,
        amount,
        repeatAmount: amount === usual ? null : usual,
        repeatAmounts,
        // Nadie puede deber más de lo que cuesta.
        debtAmount: input.debtAmount && Math.min(input.debtAmount, amount),
        source,
        repeatFrom: billingOf(current).billingDate,
        notes: null
      })
      transactions.unshift(next)
    }
    transactions[transactions.indexOf(current)] = await store.update(id, {
      ...input,
      ...NO_REPEAT
    })
  }
}

/**
 * Apunta como ingreso lo que le toca a cada persona en los cobros que ya son un gasto. Si alguien
 * había pagado ese cobro, su pago deja de contar aparte.
 */
export async function recordShares(
  { transactions: store }: MoneyRepository,
  { transactions, subscriptions }: MoneyData,
  today: string
): Promise<void> {
  const sources = new Set(transactions.map(({ source }) => source))
  for (const subscription of subscriptions) {
    for (const member of subscription.members) {
      const isMissing = (date: string) =>
        sources.has(chargeSource(subscription.id, date)) &&
        !sources.has(shareSource(subscription.id, member.id, date))
      const missing = memberCharges(subscription, member, today).filter(({ date }) =>
        isMissing(date)
      )
      if (missing.length === 0) continue
      const covered = isCovered(transactions, subscription.id, member.id)
      const parts = uncoveredPayments(
        subscription,
        member,
        (date) => covered(date) || isMissing(date),
        today
      )
      // Antes que los ingresos nuevos: si se corta, la siguiente vez se completa.
      for (const [paymentId, part] of parts) {
        const index = transactions.findIndex(({ source }) => source === `payment:${paymentId}`)
        const income = transactions[index]
        if (!income || income.amount <= part) continue
        const { id, createdAt: _created, updatedAt: _updated, ...input } = income
        if (part > 0) transactions[index] = await store.update(id, { ...input, amount: part })
        else {
          await store.remove(id)
          transactions.splice(index, 1)
        }
      }
      for (const share of missing) {
        transactions.unshift(await store.create(shareIncome(subscription, member, share)))
      }
    }
  }
}

export interface MoneyData {
  transactions: Transaction[]
  subscriptions: Subscription[]
}

/** Lee los datos y apunta los cobros y repeticiones que hayan llegado desde la última vez. */
export async function readAndRecord(
  repository: MoneyRepository,
  today = localDate()
): Promise<MoneyData> {
  const [transactions, subscriptions] = await Promise.all([
    repository.transactions.list(),
    repository.subscriptions.list()
  ])
  await recordRepeats(repository, transactions, today)
  const recorded = new Set(transactions.map((transaction) => transaction.source))
  for (const [index, subscription] of subscriptions.entries()) {
    const charges = pendingCharges(subscription, today)
    const last = charges.at(-1)?.date
    // Sin cobros nuevos no hay nada que guardar, salvo la primera vez.
    if (!last && (subscription.recordedUntil || subscription.status === 'cancelled')) continue
    for (const charge of charges) {
      // Ya está si la vez anterior se cortó antes de guardar la fecha.
      if (!recorded.has(charge.source)) {
        transactions.unshift(await repository.transactions.create(charge))
      }
    }
    const { id, createdAt: _created, updatedAt: _updated, ...input } = subscription
    subscriptions[index] = await repository.subscriptions.update(id, {
      ...input,
      recordedUntil: last ?? shiftDay(today, -1)
    })
  }
  await recordShares(repository, { transactions, subscriptions }, today)
  return { transactions, subscriptions }
}
