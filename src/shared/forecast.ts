import { suggest, type BankData } from './bank-movements'
import { plannedCharges, plannedRepeats } from './charges'
import { localDate } from './event-dates'
import { totalsOf, type Account, type TransactionInput } from './money'

export interface Upcoming extends TransactionInput {
  /** De dónde sale, si es una suscripción. */
  account: Account | null
}

/** Lo que aún tiene que llegar este mes, por fecha. */
export function upcomingThisMonth(data: BankData, today = localDate()): Upcoming[] {
  const month = today.slice(0, 7)
  // Si el banco se ha adelantado, ya está en el saldo.
  const arrived = data.movements
    .filter(({ linkedTo }) => !linkedTo)
    .flatMap((movement) => {
      const resolution = suggest(movement, data, today)
      return resolution.kind === 'wait' ? [resolution] : []
    })
  return [
    ...data.subscriptions.flatMap((item) =>
      plannedCharges(item, month, today).map((charge) => ({ ...charge, account: item.account }))
    ),
    ...data.transactions.flatMap((item) =>
      plannedRepeats(item, month, today).map((repeat) => ({ ...repeat, account: null }))
    )
  ]
    .filter((item) => !arrived.some(({ concept, date }) => concept === item.concept && date === item.date))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Saldo estimado a fin de mes: el de hoy con lo previsto. No cuenta lo que se paga desde otra
 * cuenta, ni los gastos del día a día, que no se pueden saber.
 */
export function expectedBalance(
  balance: number,
  upcoming: Upcoming[],
  accounts: (Account | undefined)[]
): number {
  const own = upcoming.filter(({ account }) => account === null || accounts.includes(account))
  return Math.round((balance + totalsOf(own).balance) * 100) / 100
}
