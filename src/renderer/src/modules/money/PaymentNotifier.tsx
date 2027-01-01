import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { debtSummary, nextDebtNotice, peopleDebts, type DebtNotice } from '@shared/debts'
import { localDate } from '@shared/event-dates'
import { paymentReminders, remindersByAccount } from '@shared/money'
import { readBanks } from './bank'
import { loadMoney } from './load-money'

const CHECK_EVERY = 60 * 60 * 1000
const STORAGE_KEY = 'payment-notice'
const DEBT_KEY = 'debt-notice'

/**
 * Notificaciones del sistema: próximos cobros, una vez al día por cuenta, y lo que te deben,
 * cuando aumenta y cada semana mientras siga pendiente. De paso apunta los cobros del día.
 */
export function PaymentNotifier() {
  const navigate = useNavigate()

  useEffect(() => {
    let stopped = false

    const notify = (key: string, title: string, body: string, page: string) => {
      const notification = new Notification(title, { body, tag: key })
      notification.onclick = () => {
        window.focus()
        void navigate(page)
      }
    }

    const check = async () => {
      await readBanks().catch(console.error)
      const { subscriptions, transactions } = await loadMoney()
      const groups = remindersByAccount(paymentReminders(subscriptions))
      if (stopped) return
      for (const { account, title, detail } of groups) {
        const key = `${STORAGE_KEY}:${account}`
        if (localStorage.getItem(key) === localDate()) continue
        localStorage.setItem(key, localDate())
        notify(key, title, detail, '/monetario/suscripciones')
      }

      const debts = debtSummary(peopleDebts(subscriptions, transactions))
      const last = JSON.parse(localStorage.getItem(DEBT_KEY) ?? 'null') as DebtNotice | null
      const { due, notice } = nextDebtNotice(last, debts?.total ?? 0)
      localStorage.setItem(DEBT_KEY, JSON.stringify(notice))
      if (due && debts) notify(DEBT_KEY, debts.title, debts.detail, '/monetario/deudas')
    }

    // Si falla, se vuelve a intentar en la siguiente comprobación.
    const run = () => void check().catch(console.error)
    run()
    const timer = setInterval(run, CHECK_EVERY)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [navigate])

  return null
}
