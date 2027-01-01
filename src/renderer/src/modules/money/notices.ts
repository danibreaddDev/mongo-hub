import { bankNotices, moneyNotices, type Notice } from '@shared/notices'
import { bankReader } from './bank'
import { loadMoney } from './load-money'
import { moneyRepository } from './repository'

export async function loadMoneyNotices(): Promise<Notice[]> {
  const [data, budgets, status] = await Promise.all([
    loadMoney(),
    moneyRepository.budgets.list(),
    bankReader.status()
  ])
  return [...bankNotices(status, data), ...moneyNotices(data, budgets)]
}
