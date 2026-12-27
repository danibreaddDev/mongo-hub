import { readAndRecord, type MoneyData } from '@shared/charges'
import { moneyRepository } from './repository'

let last: Promise<unknown> = Promise.resolve()

/** Lee los datos y apunta los cobros nuevos. De una en una, para no apuntar dos veces lo mismo. */
export function loadMoney(): Promise<MoneyData> {
  const next = last.then(() => readAndRecord(moneyRepository))
  last = next.catch(() => {})
  return next
}
