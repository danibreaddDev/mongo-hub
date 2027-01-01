import { ArrowLeftRight, CalendarClock, ChartColumn, Gauge, HandCoins, Wallet } from 'lucide-react'
import type { HubModule } from '..'
import { BANK_READ } from './bank'
import { BudgetsPage } from './BudgetsPage'
import { DebtsPage } from './DebtsPage'
import { MoneyLayout } from './MoneyLayout'
import { loadMoneyNotices } from './notices'
import { PaymentNotifier } from './PaymentNotifier'
import { SubscriptionsPage } from './SubscriptionsPage'
import { SummaryPage } from './SummaryPage'
import { TransactionsPage } from './TransactionsPage'
import { YearPage } from './YearPage'

export const moneyModule: HubModule = {
  path: 'monetario',
  name: 'Monetario',
  Layout: MoneyLayout,
  Background: PaymentNotifier,
  notices: { load: loadMoneyNotices, event: BANK_READ },
  pages: [
    { path: 'resumen', name: 'Resumen', icon: Wallet, element: <SummaryPage /> },
    {
      path: 'movimientos',
      name: 'Movimientos',
      icon: ArrowLeftRight,
      element: <TransactionsPage />
    },
    { path: 'limites', name: 'Límites', icon: Gauge, element: <BudgetsPage /> },
    { path: 'anual', name: 'Previsión anual', icon: ChartColumn, element: <YearPage /> },
    {
      path: 'suscripciones',
      name: 'Suscripciones',
      icon: CalendarClock,
      element: <SubscriptionsPage />
    },
    { path: 'deudas', name: 'Te deben', icon: HandCoins, element: <DebtsPage /> }
  ]
}
