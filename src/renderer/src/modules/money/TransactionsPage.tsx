import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { localDate } from '@shared/event-dates'
import { formatDate } from '@shared/fields'
import {
  addMonths,
  formatMoney,
  totalsOf,
  type Transaction,
  type TransactionType
} from '@shared/money'
import { useMoney } from './MoneyLayout'
import { TransactionDialog } from './TransactionDialog'

const monthName = (month: string): string =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('es', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })

export function TransactionsPage() {
  const { transactions } = useMoney()
  const [month, setMonth] = useState(() => localDate().slice(0, 7))
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [adding, setAdding] = useState<TransactionType | null>(null)

  const visible = transactions.filter((transaction) => transaction.date.startsWith(month))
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

      {visible.length === 0 ? (
        <p className="hint">No hay movimientos en {monthName(month)}.</p>
      ) : (
        <ul className="money-list">
          {visible.map((transaction) => (
            <li key={transaction.id}>
              <button onClick={() => setEditing(transaction)}>
                <span>
                  <strong>{transaction.concept}</strong>
                  <small>
                    {[formatDate(transaction.date), transaction.category]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
                <b className={transaction.type}>
                  {transaction.type === 'income' ? '+' : '−'}
                  {formatMoney(transaction.amount)}
                </b>
              </button>
            </li>
          ))}
        </ul>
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
