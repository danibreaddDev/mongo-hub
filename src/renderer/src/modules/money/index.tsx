import { ArrowLeftRight, CalendarClock, HandCoins } from 'lucide-react'
import type { HubModule } from '..'
import { DebtsPage } from './DebtsPage'
import { MoneyLayout } from './MoneyLayout'
import { PaymentNotifier } from './PaymentNotifier'
import { SubscriptionsPage } from './SubscriptionsPage'
import { TransactionsPage } from './TransactionsPage'

export const moneyModule: HubModule = {
  path: 'monetario',
  name: 'Monetario',
  Layout: MoneyLayout,
  Background: PaymentNotifier,
  pages: [
    {
      path: 'movimientos',
      name: 'Ingresos y gastos',
      icon: ArrowLeftRight,
      element: <TransactionsPage />
    },
    {
      path: 'suscripciones',
      name: 'Suscripciones',
      icon: CalendarClock,
      element: <SubscriptionsPage />
    },
    { path: 'deudas', name: 'Te deben', icon: HandCoins, element: <DebtsPage /> }
  ]
}
