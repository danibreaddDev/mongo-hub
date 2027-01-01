import { readMoney, type BankData } from '@shared/bank-movements'
import { moneyRepository } from './repository'

let last: Promise<unknown> = Promise.resolve()

/** Lee los datos, apunta los cobros nuevos y une los del banco. De una en una, para no apuntar dos veces lo mismo. */
export function loadMoney(): Promise<BankData> {
  const next = last.then(() => readMoney(moneyRepository))
  last = next.catch(() => {})
  return next
}
