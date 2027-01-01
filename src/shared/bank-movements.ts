import { bankAccount } from './bank'
import {
  chargesBetween,
  debtIncome,
  plannedRepeats,
  readAndRecord,
  recordShares,
  savePayment,
  usualAmount
} from './charges'
import { expenseDebts, memberCharges, memberDebt, type ExpenseDebt } from './debts'
import { later, localDate, shiftDay } from './event-dates'
import {
  daysBetween,
  type BankMovement,
  type Member,
  type MoneyRepository,
  type Subscription,
  type Transaction,
  type TransactionInput
} from './money'

/** Valor de linkedTo de los movimientos que no cuentan, como un traspaso entre cuentas propias. */
export const IGNORED = 'ignored'

/** Días que pueden separar un cobro de la app y el del banco. */
const MARGIN = 5
/** Lo apuntado a mano se hace el mismo día o casi. */
const MANUAL_MARGIN = 2

export interface BankData {
  transactions: Transaction[]
  subscriptions: Subscription[]
  movements: BankMovement[]
}

/** Qué hacer con un movimiento del banco. */
export type Resolution =
  /** Ya estaba apuntado. */
  | { kind: 'link'; transaction: Transaction }
  /** Cobro de una suscripción que no se había apuntado. */
  | { kind: 'charge'; charge: TransactionInput }
  /** Pago de una persona que ya se había marcado. */
  | { kind: 'paid'; paymentId: string }
  /** Pago de una persona por su parte de una suscripción. */
  | { kind: 'member'; subscription: Subscription; member: Member; charge: string | null }
  /** Pago de una persona por un gasto. */
  | { kind: 'debt'; expense: Transaction }
  | { kind: 'new'; category: string | null }
  | { kind: 'ignore' }
  /** Su cobro está previsto para dentro de unos días: se unirá entonces. */
  | { kind: 'wait'; concept: string; date: string }
  /** No está claro: lo decide la persona. */
  | { kind: 'review' }

const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)

/** Si en el concepto del banco están todas las palabras de un nombre. */
export function mentions(concept: string, name: string): boolean {
  const found = new Set(words(concept))
  const wanted = words(name)
  return wanted.length > 0 && wanted.every((word) => found.has(word))
}

/** Concepto sin números, que cambian de una vez a otra (fechas, tarjetas, referencias). */
const conceptKey = (concept: string): string =>
  words(concept)
    .filter((word) => !/\d/.test(word))
    .join(' ')

const OWN_TRANSFER = /\b(traspaso|revolut)\b/i

const isNear = (a: string, b: string, days: number): boolean => Math.abs(daysBetween(a, b)) <= days

/** Si dos importes del mismo cobro pueden ser distintos: una subida de precio o una nómina. */
const isClose = (amount: number, expected: number, margin: number): boolean =>
  Math.abs(amount - expected) <= expected * margin

const SUBSCRIPTION_MARGIN = 0.25
const REPEAT_MARGIN = 0.6

/** Lo que se decidió la última vez con el mismo concepto. */
function lastDecision(
  movement: BankMovement,
  movements: BankMovement[]
): BankMovement | undefined {
  const key = conceptKey(movement.concept)
  if (!key) return undefined
  return movements
    .filter(
      (item) =>
        item.id !== movement.id &&
        item.linkedTo &&
        item.type === movement.type &&
        conceptKey(item.concept) === key
    )
    .reduce<BankMovement | undefined>(
      (latest, item) => (!latest || item.updatedAt > latest.updatedAt ? item : latest),
      undefined
    )
}

interface Candidate {
  date: string
  score: number
}

/** El que mejor encaja: por nombre, por importe y por fecha. */
const best = <Item extends Candidate>(movement: BankMovement, items: Item[]): Item | undefined =>
  items
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Math.abs(daysBetween(movement.date, a.date)) - Math.abs(daysBetween(movement.date, b.date))
    )[0]

/** Propone qué hacer con un movimiento del banco. */
export function suggest(
  movement: BankMovement,
  { transactions, subscriptions, movements }: BankData,
  today = localDate()
): Resolution {
  const { type, amount, concept, date, bank } = movement
  const taken = new Set(movements.map((item) => item.linkedTo))
  const sources = new Set(transactions.map(({ source }) => source))
  const byId = new Map(subscriptions.map((item) => [item.id, item]))

  /** Un cobro que sale de otra cuenta solo puede ser este si lo dice el concepto. */
  const isElsewhere = (subscription?: Subscription): boolean =>
    subscription?.account === 'revolut' && bankAccount(bank) !== 'revolut'

  const score = (expected: TransactionInput, margin: number, elsewhere: boolean): number => {
    const named = margin > 0 && mentions(concept, expected.concept)
    const exact = expected.amount === amount
    if (named && (exact || isClose(amount, expected.amount, margin))) return exact ? 3 : 2
    return exact && !elsewhere ? 1 : 0
  }
  const subscriptionOf = (source: string | null): Subscription | undefined =>
    byId.get(source?.split(':')[1] ?? '')

  // Se cortó después de apuntarlo y antes de unirlo.
  const own = transactions.find(({ source }) => source === `bank:${movement.reference}`)
  if (own) return { kind: 'link', transaction: own }

  const recorded = transactions.flatMap((transaction) => {
    const { source } = transaction
    if (transaction.type !== type || taken.has(transaction.id)) return []
    if (source && /^(share|bank):/.test(source)) return []
    const isCharge = source?.startsWith('charge:') ?? false
    const isSeries = transaction.repeat !== null || (source?.startsWith('repeat:') ?? false)
    const margin = source || isSeries ? MARGIN : MANUAL_MARGIN
    if (!isNear(date, transaction.date, margin)) return []
    return [
      {
        date: transaction.date,
        resolution: { kind: 'link', transaction } as Resolution,
        score: score(
          transaction,
          isCharge ? SUBSCRIPTION_MARGIN : isSeries ? REPEAT_MARGIN : 0,
          isCharge && isElsewhere(subscriptionOf(source))
        )
      }
    ]
  })

  // Cobros que no están apuntados, por ser de antes de dar de alta la suscripción. Solo si lo dice
  // el concepto: un importe igual no basta para apuntar algo nuevo.
  const missing = (type === 'expense' ? subscriptions : []).flatMap((subscription) => {
    const last = shiftDay(date, MARGIN)
    return chargesBetween(subscription, shiftDay(date, -MARGIN), last < today ? last : today)
      .filter((charge) => !sources.has(charge.source))
      .map((charge) => ({
        date: charge.date,
        resolution: { kind: 'charge', charge } as Resolution,
        score: score(charge, SUBSCRIPTION_MARGIN, true)
      }))
  })

  const match = best(movement, [...recorded, ...missing])
  if (match) return match.resolution

  const last = shiftDay(date, MARGIN)
  const tomorrow = shiftDay(today, 1)
  const planned =
    last < tomorrow
      ? []
      : [
          ...subscriptions.flatMap((subscription) =>
            chargesBetween(subscription, tomorrow, last).map((charge) => ({
              ...charge,
              score: score(charge, SUBSCRIPTION_MARGIN, isElsewhere(subscription))
            }))
          ),
          ...transactions.flatMap((transaction) =>
            [...new Set([tomorrow.slice(0, 7), last.slice(0, 7)])]
              .flatMap((month) => plannedRepeats(transaction, month, today))
              .filter((repeat) => repeat.date <= last)
              .map((repeat) => ({ ...repeat, score: score(repeat, REPEAT_MARGIN, false) }))
          )
        ].filter((item) => item.type === type)
  const next = best(movement, planned)
  if (next) return { kind: 'wait', concept: next.concept, date: next.date }

  const previous = lastDecision(movement, movements)
  if (previous?.linkedTo === IGNORED) return { kind: 'ignore' }

  if (type === 'income') {
    const paid = subscriptions
      .flatMap(({ members }) => members.flatMap(({ payments }) => payments))
      .find(
        (payment) =>
          payment.id &&
          payment.amount === amount &&
          isNear(date, payment.date, MARGIN) &&
          !taken.has(`payment:${payment.id}`) &&
          !sources.has(`payment:${payment.id}`)
      )
    if (paid) return { kind: 'paid', paymentId: paid.id! }

    const debts = debtChoices({ transactions, subscriptions }, today)
    const named = debts.filter(({ name }) => mentions(concept, name))
    const exact = (list: DebtChoice[]) => list.filter((item) => item.amounts.includes(amount))
    const [only, another] = exact(named)
    if (only && !another) return only.resolve(amount)
    if (named.length > 0 || exact(debts).length > 0) return { kind: 'review' }
  }

  if (!previous && OWN_TRANSFER.test(concept)) return { kind: 'review' }
  const category = transactions.find(({ id }) => id === previous?.linkedTo)?.category ?? null
  return { kind: 'new', category }
}

export interface DebtChoice {
  name: string
  /** De qué es la deuda. */
  concept: string
  debt: number
  /** Importes que la saldan, entera o un cobro. */
  amounts: number[]
  resolve: (amount: number) => Resolution
}

/** Lo que aún debe cada persona, por suscripción y por gasto. */
export function debtChoices(
  { transactions, subscriptions }: Pick<BankData, 'transactions' | 'subscriptions'>,
  today = localDate()
): DebtChoice[] {
  const shared = subscriptions.flatMap((subscription) =>
    subscription.members.flatMap((member): DebtChoice[] => {
      const debt = memberDebt(subscription, member, today)
      if (debt <= 0) return []
      const pending = memberCharges(subscription, member, today)
        .filter((charge) => charge.pending > 0)
        .reverse()
      return [
        {
          name: member.name,
          concept: subscription.name,
          debt,
          amounts: [debt, ...pending.map((charge) => charge.pending)],
          resolve: (amount) => ({
            kind: 'member',
            subscription,
            member,
            charge: pending.find((charge) => charge.pending === amount)?.date ?? null
          })
        }
      ]
    })
  )
  const expenses = expenseDebts(transactions)
    .filter(({ debt }) => debt > 0)
    .map(
      ({ transaction, debt }: ExpenseDebt): DebtChoice => ({
        name: transaction.debtor!,
        concept: transaction.concept,
        debt,
        amounts: [debt],
        resolve: () => ({ kind: 'debt', expense: transaction })
      })
    )
  return [...shared, ...expenses]
}

const inputOf = <Item extends { id: string; createdAt: string; updatedAt: string }>({
  id: _id,
  createdAt: _created,
  updatedAt: _updated,
  ...input
}: Item) => input

/**
 * Aplica una decisión y actualiza los datos recibidos. El movimiento se une al final: si se corta
 * antes, la siguiente vez se reconoce lo que ya se había apuntado.
 */
export async function resolveMovement(
  repository: MoneyRepository,
  data: BankData,
  movement: BankMovement,
  resolution: Resolution
): Promise<void> {
  const { transactions, subscriptions, movements } = data
  const { amount, date } = movement
  const add = async (input: TransactionInput): Promise<string> => {
    const created = await repository.transactions.create(input)
    transactions.unshift(created)
    return created.id
  }

  const link = async (): Promise<string | null> => {
    switch (resolution.kind) {
      case 'link': {
        const { transaction } = resolution
        if (transaction.amount !== amount) {
          const input = inputOf(transaction)
          const usual = usualAmount(transaction)
          // Manda el importe del banco, sin cambiar el habitual de los meses siguientes.
          const updated = await repository.transactions.update(transaction.id, {
            ...input,
            amount,
            repeatAmount: transaction.repeat && usual !== amount ? usual : null,
            debtAmount: input.debtAmount && Math.min(input.debtAmount, amount)
          })
          transactions[transactions.findIndex(({ id }) => id === updated.id)] = updated
        }
        return transaction.id
      }
      case 'charge':
        return add({ ...resolution.charge, amount })
      case 'paid':
        return `payment:${resolution.paymentId}`
      case 'member': {
        const { subscription, member, charge } = resolution
        // Con el id del movimiento, repetirlo no apunta otro pago.
        const payment = { id: movement.id, amount, date, charge }
        const saved = await savePayment(repository, subscription, member, payment)
        subscriptions[subscriptions.findIndex(({ id }) => id === saved.id)] = saved
        transactions.splice(0, transactions.length, ...(await repository.transactions.list()))
        return `payment:${movement.id}`
      }
      case 'debt':
        return add(debtIncome(resolution.expense, { id: movement.id, amount, date, charge: null }))
      case 'new':
        return add({
          type: movement.type,
          amount,
          concept: movement.concept,
          date,
          category: resolution.category,
          source: `bank:${movement.reference}`,
          repeat: null,
          repeatFrom: null,
          repeatAmount: null,
          repeatAmounts: {},
          debtor: null,
          debtAmount: null,
          notes: null
        })
      case 'ignore':
        return IGNORED
      default:
        return null
    }
  }

  const linkedTo = await link()
  if (!linkedTo) return
  const updated = await repository.bankMovements.update(movement.id, {
    ...inputOf(movement),
    linkedTo
  })
  movements[movements.findIndex(({ id }) => id === movement.id)] = updated
}

/** Lee los datos, apunta lo que toque y une lo que haya llegado del banco. */
export async function readMoney(
  repository: MoneyRepository,
  today = localDate()
): Promise<BankData> {
  const [{ transactions, subscriptions }, movements] = await Promise.all([
    readAndRecord(repository, today),
    repository.bankMovements.list()
  ])
  const data = { transactions, subscriptions, movements }
  const waiting = movements
    .filter(({ linkedTo }) => !linkedTo)
    .sort((a, b) => a.date.localeCompare(b.date))
  let charged = false
  for (const movement of waiting) {
    const resolution = suggest(movement, data, today)
    await resolveMovement(repository, data, movement, resolution)
    charged ||= resolution.kind === 'charge'
  }
  // La parte de cada persona en los cobros que se acaban de apuntar.
  if (charged) await recordShares(repository, data, today)
  return data
}

export interface UncountedMovement {
  movement: BankMovement
  /** Por qué no suma en los totales. */
  reason: string
  /** Si falta que la persona diga qué es. */
  undecided: boolean
}

/** Movimientos del banco que no suman por sí mismos, con el motivo, para que ninguno quede oculto. */
export function uncountedMovements(data: BankData, today = localDate()): UncountedMovement[] {
  const sources = new Set(data.transactions.map(({ source }) => source))
  return data.movements.flatMap((movement): UncountedMovement[] => {
    const { linkedTo } = movement
    if (linkedTo === IGNORED) {
      return [{ movement, reason: 'Traspaso entre tus cuentas: no suma', undecided: false }]
    }
    if (linkedTo?.startsWith('payment:')) {
      // Si tiene su propio ingreso, ya sale con él.
      if (sources.has(linkedTo)) return []
      const reason = 'Pago de una suscripción compartida: ya está sumado'
      return [{ movement, reason, undecided: false }]
    }
    if (linkedTo) return []
    const resolution = suggest(movement, data, today)
    if (resolution.kind === 'wait') {
      const reason = `Es el cobro previsto de ${resolution.concept}: se unirá a él`
      return [{ movement, reason, undecided: false }]
    }
    return [{ movement, reason: 'Aún no suma: pulsa para decir qué es', undecided: true }]
  })
}

/** Primer día que se lee al conectar un banco, si no se elige otro: el del mes. */
export const defaultSince = (today = localDate()): string =>
  later(`${today.slice(0, 7)}-01`, shiftDay(today, -89))
