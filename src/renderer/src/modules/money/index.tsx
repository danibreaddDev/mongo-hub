import { ArrowLeftRight, CalendarClock, ChartColumn, HandCoins } from 'lucide-react'
import type { HubModule } from '..'
import { DebtsPage } from './DebtsPage'
import { MoneyLayout } from './MoneyLayout'
import { PaymentNotifier } from './PaymentNotifier'
import { SubscriptionsPage } from './SubscriptionsPage'
import { TransactionsPage } from './TransactionsPage'
import { YearPage } from './YearPage'

export const moneyModule: HubModule = {
  path: 'monetario',
  name: 'Monetario',
  Layout: MoneyLayout,
  Background: PaymentNotifier,
  pages: [
    { path: 'resumen', name: 'Resumen', icon: ChartColumn, element: <YearPage /> },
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
