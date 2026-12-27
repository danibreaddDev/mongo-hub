import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  isRepeated,
  pendingShares,
  plannedCharges,
  plannedRepeats,
  type Repeated
} from '@shared/charges'
import { localDate } from '@shared/event-dates'
import { expenseDebts } from '@shared/debts'
import { formatDate } from '@shared/fields'
import {
  BILLING_CYCLES,
  addMonths,
  formatMoney,
  totalsOf,
  type Subscription,
  type Transaction,
  type TransactionType
} from '@shared/money'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { plannedText } from './planned-text'
import { SubscriptionDialog } from './SubscriptionDialog'
import { TransactionDialog } from './TransactionDialog'
import { YearAmountsDialog } from './YearAmountsDialog'

const COLUMNS = [
  { type: 'income', title: 'Ingresos', empty: 'No hay ingresos' },
  { type: 'expense', title: 'Gastos', empty: 'No hay gastos' }
] as const

export function TransactionsPage() {
  const { transactions, subscriptions } = useMoney()
  const [params] = useSearchParams()
  const [month, setMonth] = useState(() => params.get('mes') ?? localDate().slice(0, 7))
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [adding, setAdding] = useState<TransactionType | null>(null)
  const [repeated, setRepeated] = useState<Repeated | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)

  const planned = [
    ...subscriptions.flatMap((item) =>
      plannedCharges(item, month).map((charge) => ({
        ...charge,
        id: charge.source!,
        planned: true,
        open: () => setSubscription(item)
      }))
    ),
    ...transactions.filter(isRepeated).flatMap((item) =>
      plannedRepeats(item, month).map((repeat) => ({
        ...repeat,
        id: `${item.id}:${repeat.date}`,
        planned: true,
        open: () => setRepeated(item)
      }))
    )
  ]
  const owed = new Map(
    expenseDebts(transactions).map(({ transaction, debt }) => [transaction.id, debt])
  )
  const unpaid = pendingShares(subscriptions)
  const visible = [
    ...planned,
    ...transactions
      .filter((transaction) => transaction.date.startsWith(month))
      .map((transaction) => ({
        ...transaction,
        planned: false,
        open: () => setEditing(transaction)
      }))
  ].sort((a, b) => b.date.localeCompare(a.date))
  const { income, expense, balance } = totalsOf(visible)

  return (
    <>
      <header className="page-header">
        <h1>Ingresos y gastos</h1>
        <div className="header-actions">
          <button className="secondary" onClick={() => setAdding('income')}>
            <Plus size={18} aria-hidden /> Añadir ingreso
          </button>
          <button className="primary" onClick={() => setAdding('expense')}>
            <Plus size={18} aria-hidden /> Añadir gasto
          </button>
        </div>
      </header>

      <div className="month">
        <button
          className="secondary"
          aria-label="Mes anterior"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2 aria-live="polite">{monthName(month)}</h2>
        <button
          className="secondary"
          aria-label="Mes siguiente"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      <dl className="money-totals">
        <div>
          <dt>Ingresos</dt>
          <dd>{formatMoney(income)}</dd>
        </div>
        <div>
          <dt>Gastos</dt>
          <dd>{formatMoney(expense)}</dd>
        </div>
        <div>
          <dt>Balance</dt>
          <dd className={balance < 0 ? 'negative' : undefined}>{formatMoney(balance)}</dd>
        </div>
      </dl>

      {planned.length > 0 && (
        <p className="hint">
          Los totales incluyen lo previsto: {plannedText(totalsOf(planned))}.
        </p>
      )}

      <div className="money-columns">
        {COLUMNS.map(({ type, title, empty }) => {
          const items = visible.filter((transaction) => transaction.type === type)
          return (
            <section key={type} aria-label={title}>
              <h3>{title}</h3>
              {items.length === 0 ? (
                <p className="hint">
                  {empty} en {monthName(month)}.
                </p>
              ) : (
                <ul className="money-list">
                  {items.map((transaction) => (
                    <li key={transaction.id} className={transaction.planned ? 'planned' : undefined}>
                      <button onClick={transaction.open}>
                        <span>
                          <strong>{transaction.concept}</strong>
                          <small>
                            {[
                              transaction.planned && 'Previsto',
                              formatDate(transaction.date),
                              transaction.category,
                              transaction.repeat && BILLING_CYCLES[transaction.repeat].label,
                              (unpaid.get(transaction.source ?? '') ?? 0) > 0 &&
                                `Falta que te pague ${formatMoney(unpaid.get(transaction.source!)!)}`,
                              (owed.get(transaction.id) ?? 0) > 0 &&
                                `${transaction.debtor} te debe ${formatMoney(owed.get(transaction.id)!)}`
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </span>
                        <b className={type}>
                          {type === 'income' ? '+' : '−'}
                          {formatMoney(transaction.amount)}
                        </b>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      {subscription && (
        <SubscriptionDialog subscription={subscription} onClose={() => setSubscription(null)} />
      )}
      {repeated && (
        <YearAmountsDialog
          transaction={repeated}
          year={Number(month.slice(0, 4))}
          onClose={() => setRepeated(null)}
        />
      )}
      {(editing || adding) && (
        <TransactionDialog
          transaction={editing ?? undefined}
          type={adding ?? undefined}
          onClose={() => {
            setEditing(null)
            setAdding(null)
          }}
        />
      )}
    </>
  )
}
