import { categorizer, sameCategory } from './categories'
import { CATEGORY, plannedCharges, plannedRepeats } from './charges'
import { localDate } from './event-dates'
import {
  addMonths,
  monthlyCost,
  sharesOf,
  sumAmounts,
  type Budget,
  type Subscription,
  type Transaction,
  type TransactionInput
} from './money'

interface SpendingData {
  transactions: Transaction[]
  subscriptions: Subscription[]
}

/** Lo que te devuelven otros: baja el gasto de su categoría en vez de contar como ingreso. */
const REFUND = /^(share|payment|debt):/

interface Entry {
  category: string | null
  /** En negativo, lo que te devuelven. */
  amount: number
  planned: boolean
  /** El gasto apuntado. */
  expense?: Transaction
}

const round = (value: number): number => Math.round(value * 100) / 100

function monthEntries(data: SpendingData, month: string, today: string) {
  const categoryOf = categorizer(data.transactions)
  const byId = new Map(data.transactions.map((item) => [item.id, item]))
  const income: TransactionInput[] = []
  const entries: Entry[] = []
  const add = (item: TransactionInput, planned: boolean, recorded?: Transaction) => {
    const refund = item.type === 'income'
    if (refund && !REFUND.test(item.source ?? '')) {
      income.push(item)
      return
    }
    // El pago de una deuda va a la categoría del gasto, aunque se haya clasificado solo.
    const [kind, id = ''] = item.source?.split(':') ?? []
    const origin = kind === 'debt' ? byId.get(id) : undefined
    entries.push({
      category: categoryOf(origin ?? item),
      amount: refund ? -item.amount : item.amount,
      planned,
      expense: refund ? undefined : recorded
    })
  }
  for (const item of data.transactions) {
    if (item.date.startsWith(month)) add(item, false, item)
  }
  const planned = [
    ...data.subscriptions.flatMap((item) => plannedCharges(item, month, today)),
    ...data.transactions.flatMap((item) => plannedRepeats(item, month, today))
  ]
  for (const item of planned) add(item, true)
  return { income: sumAmounts(income), entries }
}

export interface BudgetUse {
  budget: Budget
  /** Lo gastado, sin lo que te han devuelto. */
  spent: number
  /** Lo que aún tiene que llegar este mes. */
  planned: number
  /** Lo que queda contando lo previsto; negativo si se pasa. */
  left: number
  expenses: Transaction[]
}

/** Parte del límite a partir de la que se avisa. */
const NEAR = 0.8

export const budgetState = ({ budget, spent, planned, left }: BudgetUse): 'ok' | 'near' | 'over' =>
  left < 0 ? 'over' : spent + planned >= budget.amount * NEAR ? 'near' : 'ok'

export interface MonthPlan {
  uses: BudgetUse[]
  /** Gastos que no se han podido clasificar. */
  uncategorized: Transaction[]
  /** Ingresos, con los previstos y sin lo que te devuelven. */
  income: number
  /** Lo que se ahorra si se gasta cada límite entero y nada más fuera de ellos. */
  savings: number
}

/** Cómo van los límites en un mes («2026-12»). */
export function monthPlan(
  data: SpendingData,
  budgets: Budget[],
  month: string,
  today = localDate()
): MonthPlan {
  const { income, entries } = monthEntries(data, month, today)
  const uses = budgets
    .map((budget): BudgetUse => {
      const own = entries.filter(({ category }) => sameCategory(category, budget.category))
      const spent = Math.max(0, sumAmounts(own.filter(({ planned }) => !planned)))
      const planned = Math.max(0, sumAmounts(own.filter((entry) => entry.planned)))
      return {
        budget,
        spent,
        planned,
        left: round(budget.amount - spent - planned),
        expenses: own.flatMap(({ expense }) => expense ?? [])
      }
    })
    .sort((a, b) => a.budget.category.localeCompare(b.budget.category, 'es'))
  const others = entries.filter(
    ({ category }) => !budgets.some((budget) => sameCategory(category, budget.category))
  )
  const limited = uses.map(({ budget, spent, planned }) => ({
    amount: Math.max(budget.amount, spent + planned)
  }))
  return {
    uses,
    uncategorized: entries.flatMap(({ category, expense }) =>
      category === null && expense ? [expense] : []
    ),
    income,
    savings: round(income - sumAmounts(limited) - sumAmounts(others))
  }
}

/** Categorías para las que se propone un límite. */
export const SUGGESTED_BUDGETS = [CATEGORY, 'Ocio', 'Restaurantes']

/** Meses que se miran para saber lo habitual. */
const USUAL_MONTHS = 3

/**
 * Lo que se suele gastar al mes en una categoría, o null si no hay con qué saberlo. En las
 * suscripciones, su coste medio sin la parte de los demás.
 */
export function usualSpending(
  data: SpendingData,
  category: string,
  today = localDate()
): number | null {
  if (sameCategory(category, CATEGORY)) {
    const active = data.subscriptions.filter(({ status }) => status === 'active')
    const own = active.map(({ amount, cycle, members }) => ({
      cycle,
      amount: Math.max(0, amount - sharesOf(members))
    }))
    return active.length > 0 ? round(monthlyCost(own)) : null
  }
  const spent = Array.from({ length: USUAL_MONTHS }, (_, index) => {
    const month = addMonths(today.slice(0, 7), -1 - index)
    const { entries } = monthEntries(data, month, today)
    return sumAmounts(entries.filter((entry) => sameCategory(entry.category, category)))
  }).filter((amount) => amount > 0)
  return spent.length > 0 ? round(sumAmounts(spent.map((amount) => ({ amount }))) / spent.length) : null
}
