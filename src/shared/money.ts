import { z } from 'zod'
import { localDate } from './event-dates'
import { blankToNull, isoDate, optionalDate, optionalNumber, optionalText, requiredText } from './fields'
import type { CollectionStore, Stored } from './store'

const AMOUNT_MESSAGE = 'Escribe un importe mayor que 0, con dos decimales como mucho'

/** Admite «1.234,56 €», «12,99» y «12.99». Un punto seguido de tres cifras separa los miles. */
export const parseAmount = (value: unknown): unknown => {
  if (typeof value !== 'string') return value
  const text = value.replace(/[\s€]/g, '')
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) {
    return Number(text.replaceAll('.', '').replace(',', '.'))
  }
  return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : NaN
}

const positiveAmount = z
  .number({ error: AMOUNT_MESSAGE })
  .positive(AMOUNT_MESSAGE)
  .max(9_999_999, 'El importe es demasiado grande')

/** Importe en euros, siempre positivo. */
export const amount = z.preprocess(parseAmount, positiveAmount)
const optionalAmount = z.preprocess(
  (value) => parseAmount(blankToNull(value)),
  positiveAmount.nullable()
)

export const TRANSACTION_TYPES = ['expense', 'income'] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]
export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Gasto',
  income: 'Ingreso'
}

/** Cada cuánto se cobra, en meses o en días. */
export const BILLING_CYCLES = {
  weekly: { label: 'Cada semana', days: 7 },
  monthly: { label: 'Cada mes', months: 1 },
  quarterly: { label: 'Cada 3 meses', months: 3 },
  biannual: { label: 'Cada 6 meses', months: 6 },
  yearly: { label: 'Cada año', months: 12 }
} satisfies Record<string, { label: string } & ({ days: number } | { months: number })>
export type BillingCycle = keyof typeof BILLING_CYCLES
const CYCLES = Object.keys(BILLING_CYCLES) as [BillingCycle, ...BillingCycle[]]

const transactionFields = z.object({
  type: z.enum(TRANSACTION_TYPES, 'Elige un tipo'),
  amount,
  concept: requiredText('Escribe el concepto'),
  date: isoDate,
  category: optionalText(),
  /** Cobro o pago de una suscripción del que sale; null si se apuntó a mano. No se repite. */
  source: optionalText(),
  /** Cada cuánto se repite. Solo lo lleva el último: al apuntarse el siguiente, pasa a ese. */
  repeat: z.preprocess(blankToNull, z.enum(CYCLES, 'Elige una opción').nullable()),
  /** Desde qué fecha se cuentan las repeticiones; null si es la del propio movimiento. */
  repeatFrom: optionalDate,
  /** El importe habitual, si el de esta vez es distinto; null si es el mismo. */
  repeatAmount: optionalAmount,
  /** Importes distintos de fechas que aún no han llegado; las claves son las de repeatKey. */
  repeatAmounts: z.preprocess((value) => value ?? {}, z.record(z.string(), positiveAmount)),
  /** Quién te debe este gasto, si te lo debe alguien. */
  debtor: optionalText(),
  /** Cuánto te debe; null si es el importe entero. */
  debtAmount: optionalAmount,
  notes: optionalText(5000)
})

export const transactionSchema = transactionFields.refine(
  ({ amount, debtAmount }) => (debtAmount ?? 0) <= amount,
  { path: ['debtAmount'], message: 'No puede deberte más de lo que ha costado' }
)

export const ACCOUNTS = ['revolut', 'bank', 'paypal', 'other'] as const
export type Account = (typeof ACCOUNTS)[number]
export const ACCOUNT_LABELS: Record<Account, string> = {
  revolut: 'Revolut',
  bank: 'Banco',
  paypal: 'PayPal',
  other: 'Otra'
}

export const SUBSCRIPTION_STATUSES = ['active', 'cancelled'] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]
export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Activa',
  cancelled: 'Cancelada'
}

export const DEFAULT_REMINDER_DAYS = 3

/** Lo que le toca a una persona en un cobro. */
const memberShareSchema = z.object({ amount, date: isoDate })

export const debtPaymentSchema = z.object({
  /** Para encontrar su ingreso; los pagos antiguos no lo tienen. */
  id: optionalText(),
  amount,
  date: isoDate,
  /** Fecha del cobro que paga; sin ella, cubre lo más antiguo que esté pendiente. */
  charge: optionalDate
})

const memberSchema = z.object({
  id: z.string().min(1),
  name: requiredText('Escribe el nombre de cada persona'),
  /** Lo que pone en cada cobro; 0 si ya no participa pero se conserva su deuda. */
  share: z.preprocess(
    parseAmount,
    z
      .number({ error: 'Escribe lo que paga cada persona, con dos decimales como mucho' })
      .min(0)
      .max(9_999_999, 'El importe es demasiado grande')
  ),
  /** Desde cuándo se le cuentan los cobros. */
  since: isoDate,
  /** Lo que le tocó con condiciones anteriores (otra parte u otro ciclo), y hasta qué día. */
  carried: z.array(memberShareSchema).default([]),
  carriedUntil: optionalDate,
  payments: z.array(debtPaymentSchema).default([])
})

/** El formulario envía la lista como JSON. */
const memberList = z.preprocess(
  (value) => (typeof value === 'string' ? JSON.parse(value) : (value ?? [])),
  z.array(memberSchema).max(50, 'Máximo 50 personas')
)

export const subscriptionSchema = z
  .object({
    name: requiredText('Escribe el nombre'),
    amount,
    cycle: z.enum(CYCLES, 'Elige cada cuánto se cobra'),
    /** Fecha de un cobro cualquiera: los siguientes se calculan a partir de ella. */
    billingDate: isoDate,
    account: z.enum(ACCOUNTS, 'Elige una cuenta'),
    /** Días de antelación con los que se avisa. */
    reminderDays: optionalNumber(0, 30, true).transform((days) => days ?? DEFAULT_REMINDER_DAYS),
    status: z.enum(SUBSCRIPTION_STATUSES, 'Elige un estado'),
    /** Cobro para el que ya está el dinero listo: de ese no se avisa más. */
    readyFor: optionalDate,
    /** Hasta qué día están apuntados sus cobros como gasto. */
    recordedUntil: optionalDate,
    /** Personas con las que se comparte, sin contarme a mí. */
    members: memberList,
    notes: optionalText(5000)
  })
  .refine(({ amount, members }) => sharesOf(members) <= amount, {
    path: ['members'],
    message: 'Entre todos pagan más de lo que cuesta la suscripción'
  })

/** Movimiento leído del banco. */
export const bankMovementSchema = z.object({
  /** Identifica el movimiento en su cuenta: no puede haber dos iguales. */
  reference: z.string().min(1),
  bank: z.string().min(1),
  type: z.enum(TRANSACTION_TYPES),
  amount: positiveAmount,
  concept: z.string().min(1).max(200),
  date: isoDate,
  /** El movimiento de la app o el pago con el que se ha unido; null si está por revisar. */
  linkedTo: optionalText()
})

/** Límite de gasto al mes de una categoría. */
export const budgetSchema = z.object({
  category: z.string().trim().min(1, 'Escribe la categoría').max(60),
  amount
})

export type MemberShare = z.output<typeof memberShareSchema>
export type DebtPayment = z.output<typeof debtPaymentSchema>
export type Member = z.output<typeof memberSchema>
export type TransactionInput = z.output<typeof transactionSchema>
export type Transaction = TransactionInput & Stored
export type SubscriptionInput = z.output<typeof subscriptionSchema>
export type Subscription = SubscriptionInput & Stored

export type BudgetInput = z.output<typeof budgetSchema>
export type Budget = BudgetInput & Stored
export type BankMovementInput = z.output<typeof bankMovementSchema>
export type BankMovement = BankMovementInput & Stored

/** Contrato de datos del módulo. */
export interface MoneyRepository {
  transactions: CollectionStore<Transaction, TransactionInput>
  subscriptions: CollectionStore<Subscription, SubscriptionInput>
  bankMovements: CollectionStore<BankMovement, BankMovementInput>
  budgets: CollectionStore<Budget, BudgetInput>
}

const euros = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always'
})
export const formatMoney = (value: number): string => euros.format(value)

/** Suma en céntimos: con decimales, 0,1 + 0,2 no da 0,3. */
export const sumAmounts = (items: { amount: number }[]): number =>
  items.reduce((total, item) => total + Math.round(item.amount * 100), 0) / 100

/** Lo que ponen entre todas las personas en cada cobro. */
export const sharesOf = (members: Pick<Member, 'share'>[]): number =>
  sumAmounts(members.map(({ share }) => ({ amount: share })))

/** Ingresos, gastos y lo que queda. */
export function totalsOf(transactions: Pick<Transaction, 'type' | 'amount'>[]) {
  const income = sumAmounts(transactions.filter((item) => item.type === 'income'))
  const expense = sumAmounts(transactions.filter((item) => item.type === 'expense'))
  return { income, expense, balance: Math.round((income - expense) * 100) / 100 }
}

/** Suma meses a «2026-12» o a una fecha. Si el mes no tiene ese día, usa el último. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number?]
  const first = new Date(Date.UTC(year, month - 1 + months, 1))
  if (day === undefined) return first.toISOString().slice(0, 7)
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
  first.setUTCDate(Math.min(day, lastDay))
  return first.toISOString().slice(0, 10)
}

const DAY = 24 * 60 * 60 * 1000

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY)

type Billing = Pick<Subscription, 'billingDate' | 'cycle'>

/** Fecha de un cobro, contando desde el de referencia; los anteriores son negativos. */
function paymentAt({ billingDate, cycle }: Billing, count: number): string {
  const every = BILLING_CYCLES[cycle]
  // Siempre desde la fecha original: uno del día 31 pasa por el 28 y vuelve al 31.
  return 'months' in every
    ? addMonths(billingDate, every.months * count)
    : new Date(Date.parse(billingDate) + every.days * DAY * count).toISOString().slice(0, 10)
}

/** Fechas de los cobros entre dos días, los dos incluidos, aunque sean anteriores al de referencia. */
export function paymentsBetween(billing: Billing, from: string, to: string): string[] {
  const every = BILLING_CYCLES[billing.cycle]
  // Se empieza cerca, y nunca después del primero: los meses tienen entre 28 y 31 días.
  const monthDays = from > billing.billingDate ? 31 : 28
  const cycleDays = 'months' in every ? every.months * monthDays : every.days
  let count = Math.floor(daysBetween(billing.billingDate, from) / cycleDays) - 1
  while (paymentAt(billing, count) < from) count++
  const dates: string[] = []
  for (let date = paymentAt(billing, count); date <= to; date = paymentAt(billing, ++count)) {
    dates.push(date)
  }
  return dates
}

/** Próximo cobro; el de hoy cuenta como próximo. */
export function nextPayment(billing: Billing, today = localDate()): string {
  let count = 0
  while (paymentAt(billing, count) < today) count++
  return paymentAt(billing, count)
}

/** Lo que cuestan de media al mes varias suscripciones. */
export const monthlyCost = (subscriptions: Pick<Subscription, 'amount' | 'cycle'>[]): number =>
  yearlyCost(subscriptions) / 12

export const yearlyCost = (subscriptions: Pick<Subscription, 'amount' | 'cycle'>[]): number =>
  subscriptions.reduce((total, { amount, cycle }) => {
    const every = BILLING_CYCLES[cycle]
    return total + amount * ('months' in every ? 12 / every.months : 365 / every.days)
  }, 0)

export interface PaymentReminder {
  subscription: Subscription
  /** Día del cobro. */
  date: string
  daysLeft: number
}

/** Cobros cercanos para los que todavía no está listo el dinero, del más próximo al más lejano. */
export const paymentReminders = (
  subscriptions: Subscription[],
  today = localDate()
): PaymentReminder[] =>
  subscriptions
    .filter((subscription) => subscription.status === 'active')
    .map((subscription) => {
      const date = nextPayment(subscription, today)
      return { subscription, date, daysLeft: daysBetween(today, date) }
    })
    .filter(
      ({ subscription, date, daysLeft }) =>
        daysLeft <= subscription.reminderDays && subscription.readyFor !== date
    )
    .sort((a, b) => a.date.localeCompare(b.date))

/** «hoy», «mañana» o «en 5 días». */
export const formatDaysLeft = (days: number): string =>
  days === 0 ? 'hoy' : days === 1 ? 'mañana' : `en ${days} días`

export interface AccountReminder {
  account: Account
  reminders: PaymentReminder[]
  title: string
  detail: string
}

/** Un aviso por cuenta, para ingresar de una vez todo lo que haga falta en ella. */
export function remindersByAccount(reminders: PaymentReminder[]): AccountReminder[] {
  return ACCOUNTS.map((account) => {
    const own = reminders.filter((reminder) => reminder.subscription.account === account)
    const total = formatMoney(sumAmounts(own.map((reminder) => reminder.subscription)))
    const when = own[0] && formatDaysLeft(own[0].daysLeft)
    return {
      account,
      reminders: own,
      title:
        account === 'revolut'
          ? `Ten ${total} en Revolut: el primer cobro es ${when}`
          : `Próximos cobros (${ACCOUNT_LABELS[account]}): ${total}, el primero ${when}`,
      detail: own
        .map(
          ({ subscription, daysLeft }) =>
            `${subscription.name}: ${formatMoney(subscription.amount)} ${formatDaysLeft(daysLeft)}`
        )
        .join(' · ')
    }
  }).filter((group) => group.reminders.length > 0)
}
