import { bankAccount, bankLabel } from './bank'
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
  totalsOf,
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
  /** Con chosen, lo ha dicho la persona y no se cambia solo. */
  | { kind: 'new'; category: string | null; chosen?: boolean }
  | { kind: 'ignore' }
  /** Su cobro está previsto para dentro de unos días: se unirá entonces. */
  | { kind: 'wait'; concept: string; date: string }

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

const isRevolut = ({ bank }: BankMovement): boolean => bankAccount(bank) === 'revolut'
/** Dinero que va a la cuenta de Revolut o vuelve de ella, leído desde otro banco. */
const namesRevolut = (movement: BankMovement): boolean =>
  !isRevolut(movement) && mentions(movement.concept, 'Revolut')
/** Dinero que se mete en Revolut desde una tarjeta o cuenta propia. */
const isTopUp = (movement: BankMovement): boolean =>
  isRevolut(movement) &&
  movement.type === 'income' &&
  /\b(top[\s-]?up|recarga)\b/i.test(movement.concept)

const sourceOf = ({ reference }: BankMovement): string => `bank:${reference}`
const chosenSourceOf = (movement: BankMovement): string => `${sourceOf(movement)}:chosen`
const isOwn = (movement: BankMovement, { source }: Transaction): boolean =>
  source === sourceOf(movement) || source === chosenSourceOf(movement)

/** Si la persona ha decidido que es un ingreso o un gasto, o lo ha editado. */
const isChosen = ({ source, createdAt, updatedAt }: Transaction): boolean =>
  updatedAt !== createdAt || (source?.endsWith(':chosen') ?? false)

/** Palabras que identifican a alguien: sin números ni las de cualquier transferencia. */
const nameWords = (concept: string): string[] =>
  words(concept).filter((word) => !/\d/.test(word) && !GENERIC_WORDS.has(word))

/**
 * Traspasos entre cuentas propias, con el nombre del otro banco o null si no se sabe. Con los dos
 * bancos conectados, el mismo dinero llega dos veces: se emparejan la salida de uno y la entrada en
 * el otro por importe y fecha, si alguna nombra a Revolut o las dos nombran a la misma persona.
 */
function findTransfers({
  transactions,
  movements
}: Pick<BankData, 'transactions' | 'movements'>): Map<string, string | null> {
  const found = new Map<string, string | null>()
  for (const movement of movements) {
    if (namesRevolut(movement)) found.set(movement.id, 'Revolut')
    else if (isTopUp(movement)) found.set(movement.id, null)
  }

  const byId = new Map(transactions.map((item) => [item.id, item]))
  /** Si aún no se sabe qué es, o solo lo ha dicho la app. */
  const isOpen = (movement: BankMovement): boolean => {
    if (!movement.linkedTo || movement.linkedTo === IGNORED) return true
    const recorded = byId.get(movement.linkedTo)
    return recorded !== undefined && isOwn(movement, recorded) && !isChosen(recorded)
  }
  const open = movements.filter(isOpen)
  const byAmount = new Map<number, BankMovement[]>()
  for (const item of open.filter(isRevolut)) {
    byAmount.set(item.amount, [...(byAmount.get(item.amount) ?? []), item])
  }

  const taken = new Set<string>()
  // Primero los que nombran a Revolut, que son seguros.
  const others = open
    .filter((item) => !isRevolut(item))
    .sort((a, b) => Number(namesRevolut(b)) - Number(namesRevolut(a)) || a.date.localeCompare(b.date))
  for (const movement of others) {
    const named = namesRevolut(movement)
    const candidates = (byAmount.get(movement.amount) ?? []).filter(
      (item) =>
        item.type !== movement.type && !taken.has(item.id) && isNear(item.date, movement.date, MARGIN)
    )
    if (candidates.length === 0) continue
    const own = new Set(nameWords(movement.concept))
    const pair =
      best(
        movement,
        candidates.map((item) => {
          const samePerson = nameWords(item.concept).filter((word) => own.has(word)).length >= 2
          return { ...item, score: samePerson || (named && isTopUp(item)) ? 1 : 0 }
        })
      ) ?? (named && candidates.length === 1 ? candidates[0] : undefined)
    if (!pair) continue
    taken.add(pair.id)
    found.set(movement.id, bankLabel(pair.bank))
    found.set(pair.id, bankLabel(movement.bank))
  }
  return found
}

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
    (subscription?.account === 'revolut' || subscription?.account === 'bank') &&
    bankAccount(bank) !== subscription.account

  const transfers = findTransfers({ transactions, movements })
  const transfer = transfers.has(movement.id)

  const score = (expected: TransactionInput, margin: number, elsewhere: boolean): number => {
    const named = margin > 0 && mentions(concept, expected.concept)
    const exact = expected.amount === amount
    if (named && (exact || isClose(amount, expected.amount, margin))) return exact ? 3 : 2
    // Un traspaso puede tener por casualidad el importe de un cobro.
    return exact && !elsewhere && !transfer ? 1 : 0
  }
  const subscriptionOf = (source: string | null): Subscription | undefined =>
    byId.get(source?.split(':')[1] ?? '')

  // Se cortó después de apuntarlo y antes de unirlo.
  const own = transactions.find((item) => isOwn(movement, item))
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
  // Que otro fuera un traspaso por su pareja no dice nada de este.
  if (previous?.linkedTo === IGNORED && !transfers.has(previous.id)) return { kind: 'ignore' }

  if (type === 'income') {
    const paid = subscriptions
      .flatMap(({ members }) => members.flatMap(({ payments }) => payments))
      .find(
        (payment) =>
          payment.id &&
          !transfer &&
          payment.amount === amount &&
          isNear(date, payment.date, MARGIN) &&
          !taken.has(`payment:${payment.id}`) &&
          !sources.has(`payment:${payment.id}`)
      )
    if (paid) return { kind: 'paid', paymentId: paid.id! }

    // Solo si lo dice el concepto: un importe igual no basta para dar por pagada una deuda.
    const debt = debtChoices({ transactions, subscriptions }, today).find(
      ({ name, amounts }) => amounts.includes(amount) && mentions(concept, name)
    )
    if (debt) return debt.resolve(amount)
  }

  const before = transactions.find(({ id }) => id === previous?.linkedTo)
  const category = before?.category ?? null
  if (!transfer) return { kind: 'new', category }
  return before && isChosen(before) ? { kind: 'new', category, chosen: true } : { kind: 'ignore' }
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
          source: resolution.chosen ? chosenSourceOf(movement) : sourceOf(movement),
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

  // Si antes se había apuntado solo como otra cosa, deja de contar.
  const before = transactions.findIndex(
    (item) => item.id === movement.linkedTo && isOwn(movement, item)
  )
  if (before >= 0 && linkedTo !== movement.linkedTo) {
    await repository.transactions.remove(movement.linkedTo!)
    transactions.splice(before, 1)
  }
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
  // Traspasos que se apuntaron solos como ingreso o gasto, antes de que llegara el otro lado.
  const byId = new Map(transactions.map((item) => [item.id, item]))
  const transfers = findTransfers(data)
  for (const movement of movements.filter(({ id }) => transfers.has(id))) {
    const recorded = byId.get(movement.linkedTo ?? '')
    if (recorded && isOwn(movement, recorded) && !isChosen(recorded)) {
      await resolveMovement(repository, data, movement, { kind: 'ignore' })
    }
  }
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
  /** Más claro que el concepto del banco, si lo hay. */
  name?: string
  /** Por qué no suma en los totales. */
  reason: string
}

/** Movimientos del banco que no suman por sí mismos, con el motivo, para que ninguno quede oculto. */
export function uncountedMovements(data: BankData, today = localDate()): UncountedMovement[] {
  const sources = new Set(data.transactions.map(({ source }) => source))
  const transfers = findTransfers(data)
  return data.movements.flatMap((movement): UncountedMovement[] => {
    const { linkedTo } = movement
    if (linkedTo === IGNORED) {
      const other = transfers.get(movement.id)
      if (!other) return [{ movement, reason: 'Traspaso, no suma' }]
      const name = `Traspaso ${movement.type === 'expense' ? 'a' : 'desde'} ${other}`
      return [{ movement, name, reason: 'No suma' }]
    }
    if (linkedTo?.startsWith('payment:')) {
      // Si tiene su propio ingreso, ya sale con él.
      return sources.has(linkedTo) ? [] : [{ movement, reason: 'Pago de suscripción, ya sumado' }]
    }
    if (linkedTo) return []
    const resolution = suggest(movement, data, today)
    const reason =
      resolution.kind === 'wait' ? `Ya previsto en ${resolution.concept}` : 'Aún sin apuntar'
    return [{ movement, reason }]
  })
}

/** Lo que se ha pasado a Revolut en un mes y lo que ha vuelto, visto desde los otros bancos. */
export function revolutTransfers(
  data: Pick<BankData, 'transactions' | 'movements'>,
  month: string
) {
  const transfers = findTransfers(data)
  const { income, expense } = totalsOf(
    data.movements.filter(
      (movement) =>
        movement.linkedTo === IGNORED &&
        movement.date.startsWith(month) &&
        !isRevolut(movement) &&
        transfers.has(movement.id)
    )
  )
  return { sent: expense, returned: income }
}

const LINKING_WORDS = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'por', 'y'])

/** Concepto fácil de leer: los bancos lo mandan en mayúsculas. */
export function readableConcept(concept: string): string {
  if (concept !== concept.toUpperCase()) return concept
  return concept
    .split(/\s+/)
    .map((word, index) => {
      if (/\d/.test(word)) return word
      const lower = word.toLowerCase()
      if (index > 0 && LINKING_WORDS.has(lower)) return lower
      return lower.replace(/\p{L}/u, (letter) => letter.toUpperCase())
    })
    .join(' ')
}

const GENERIC_WORDS = new Set([
  ...LINKING_WORDS,
  ...['abono', 'adeudo', 'bizum', 'compra', 'enviado', 'favor', 'pago', 'recibido', 'recibo'],
  ...['tarjeta', 'transferencia', 'from', 'payment', 'transfer']
])

/** Iniciales de quien paga o cobra, sin palabras como «bizum» o «compra». */
export function initials(concept: string): string {
  const all = concept.match(/\p{L}+/gu) ?? []
  const own = all.filter((word) => !GENERIC_WORDS.has(word.toLowerCase()))
  return (own.length > 0 ? own : all)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')
}

/** Primer día que se lee al conectar un banco, si no se elige otro: el del mes. */
export const defaultSince = (today = localDate()): string =>
  later(`${today.slice(0, 7)}-01`, shiftDay(today, -89))
