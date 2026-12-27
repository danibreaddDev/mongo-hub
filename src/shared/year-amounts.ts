import { plannedRepeats, repeatKey, usualAmount, type Repeated } from './charges'
import { localDate } from './event-dates'
import type { Transaction, TransactionInput } from './money'

/** Una de las veces que toca un movimiento que se repite. */
export interface Occurrence {
  date: string
  amount: number
  /** El movimiento, si ya está apuntado. */
  transaction?: Transaction
}

/** Todas las veces que toca en un año, por fecha: las apuntadas y las previstas. */
export function occurrencesOf(
  latest: Repeated,
  transactions: Transaction[],
  year: number,
  today = localDate()
): Occurrence[] {
  const byId = new Map(transactions.map((item) => [item.id, item]))
  const recorded: Occurrence[] = []
  // Cada uno apunta al anterior, hasta el primero.
  let item: Transaction | undefined = latest
  while (item) {
    recorded.unshift({ date: item.date, amount: item.amount, transaction: item })
    const [kind, previous]: string[] = item.source?.split(':') ?? []
    item = kind === 'repeat' && previous ? byId.get(previous) : undefined
  }
  const planned = Array.from({ length: 12 }, (_, index) =>
    plannedRepeats(latest, `${year}-${String(index + 1).padStart(2, '0')}`, today)
  ).flat()
  return [
    ...recorded.filter(({ date }) => date.startsWith(`${year}-`)),
    ...planned.map(({ date, amount }) => ({ date, amount }))
  ].sort((a, b) => a.date.localeCompare(b.date))
}

const inputOf = (transaction: Transaction, amount: number): TransactionInput => {
  const { id: _id, createdAt: _created, updatedAt: _updated, ...input } = transaction
  // Nadie puede deber más de lo que cuesta.
  const debtAmount = input.debtAmount && Math.min(input.debtAmount, amount)
  return { ...input, amount, debtAmount }
}

/**
 * Lo que hay que guardar al cambiar el importe habitual y los de algunas fechas. Las fechas que no
 * se tocan siguen al habitual, salvo las que ya tenían uno propio.
 */
export function amountChanges(
  latest: Repeated,
  occurrences: Occurrence[],
  usual: number,
  amounts: Record<string, number>
): { id: string; input: TransactionInput }[] {
  const changes: { id: string; input: TransactionInput }[] = []
  const repeatAmounts = { ...latest.repeatAmounts }
  let latestAmount = latest.amount
  for (const { date, amount, transaction } of occurrences) {
    const next = amounts[date] ?? amount
    if (next === amount) continue
    if (transaction?.id === latest.id) latestAmount = next
    else if (transaction) changes.push({ id: transaction.id, input: inputOf(transaction, next) })
    else repeatAmounts[repeatKey(latest.repeat, date)] = next
  }
  const usualChanged = usual !== usualAmount(latest)
  if (
    usualChanged ||
    latestAmount !== latest.amount ||
    JSON.stringify(repeatAmounts) !== JSON.stringify(latest.repeatAmounts)
  ) {
    changes.push({
      id: latest.id,
      input: {
        ...inputOf(latest, latestAmount),
        repeatAmount: usual === latestAmount ? null : usual,
        repeatAmounts
      }
    })
  }
  return changes
}
