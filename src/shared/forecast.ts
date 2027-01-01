import { bankAccount } from './bank'
import { suggest, type BankData } from './bank-movements'
import { plannedCharges, plannedRepeats } from './charges'
import { localDate } from './event-dates'
import { totalsOf, type Account, type Transaction, type TransactionInput } from './money'

export interface Upcoming extends TransactionInput {
  /** La cuenta a la que llega o de la que sale. */
  account: Account
}

/** La cuenta en la que se vio lo que se repite, o la del banco si aún no se ha visto en ninguna. */
export function accountOf(
  { id, source }: Transaction,
  { movements }: Pick<BankData, 'movements'>
): Account {
  const previous = source?.startsWith('repeat:') ? source.slice('repeat:'.length) : undefined
  const movement =
    movements.find(({ linkedTo }) => linkedTo === id) ??
    movements.find(({ linkedTo }) => previous !== undefined && linkedTo === previous)
  return (movement && bankAccount(movement.bank)) ?? 'bank'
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
      plannedRepeats(item, month, today).map((repeat) => ({
        ...repeat,
        account: accountOf(item, data)
      }))
    )
  ]
    .filter((item) => !arrived.some(({ concept, date }) => concept === item.concept && date === item.date))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Saldo estimado de una cuenta a fin de mes: el de hoy con lo previsto en ella. No cuenta los gastos
 * del día a día, que no se pueden saber.
 */
export function expectedBalance(
  balance: number,
  upcoming: Upcoming[],
  account: Account | undefined
): number {
  const own = upcoming.filter((item) => item.account === account)
  return Math.round((balance + totalsOf(own).balance) * 100) / 100
}
