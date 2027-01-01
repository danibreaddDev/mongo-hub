import { categorizer } from './categories'
import { plannedCharges, plannedRepeats } from './charges'
import { localDate } from './event-dates'
import {
  sumAmounts,
  totalsOf,
  type Subscription,
  type Transaction,
  type TransactionInput,
  type TransactionType
} from './money'

type Totals = ReturnType<typeof totalsOf>

export interface MonthSummary extends Totals {
  /** «2026-12». */
  month: string
  /** La parte de esos totales que aún no ha llegado. */
  planned: Totals
}

export interface CategoryTotal {
  name: string
  amount: number
}

export interface YearSummary extends Totals {
  months: MonthSummary[]
  planned: Totals
  /** De mayor a menor, con lo previsto incluido. */
  categories: Record<TransactionType, CategoryTotal[]>
}

const NO_CATEGORY = 'Sin categoría'

function categoriesOf(
  items: TransactionInput[],
  type: TransactionType,
  categoryOf: (item: TransactionInput) => string | null
): CategoryTotal[] {
  const groups = new Map<string, { name: string; items: TransactionInput[] }>()
  for (const item of items) {
    if (item.type !== type) continue
    const name = categoryOf(item) ?? NO_CATEGORY
    const key = name.toLocaleLowerCase('es')
    const group = groups.get(key) ?? { name, items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((group) => ({ name: group.name, amount: sumAmounts(group.items) }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'))
}

/** Ingresos y gastos de un año, mes a mes. Lo que falta por llegar cuenta como previsto. */
export function yearSummary(
  transactions: Transaction[],
  subscriptions: Subscription[],
  year: number,
  today = localDate()
): YearSummary {
  const all: TransactionInput[] = []
  const allPlanned: TransactionInput[] = []
  const months = Array.from({ length: 12 }, (_, index): MonthSummary => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const planned = [
      ...subscriptions.flatMap((item) => plannedCharges(item, month, today)),
      ...transactions.flatMap((item) => plannedRepeats(item, month, today))
    ]
    const items = [...transactions.filter(({ date }) => date.startsWith(month)), ...planned]
    all.push(...items)
    allPlanned.push(...planned)
    return { month, ...totalsOf(items), planned: totalsOf(planned) }
  })
  const categoryOf = categorizer(transactions)
  return {
    ...totalsOf(all),
    months,
    planned: totalsOf(allPlanned),
    categories: {
      income: categoriesOf(all, 'income', categoryOf),
      expense: categoriesOf(all, 'expense', categoryOf)
    }
  }
}

/** Valores del eje, desde 0 hasta cubrir el máximo, con pasos redondos. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0]
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough)! * power
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step)
}
