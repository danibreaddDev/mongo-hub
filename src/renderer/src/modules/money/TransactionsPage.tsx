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
import { bankLabel } from '@shared/bank'
import { uncountedMovements } from '@shared/bank-movements'
import { localDate } from '@shared/event-dates'
import { expenseDebts } from '@shared/debts'
import { formatDate } from '@shared/fields'
import {
  ACCOUNT_LABELS,
  BILLING_CYCLES,
  TRANSACTION_TYPE_LABELS,
  addMonths,
  formatMoney,
  totalsOf,
  type BankMovement,
  type Subscription,
  type Transaction,
  type TransactionType
} from '@shared/money'
import { BankMovementDialog } from './BankMovementDialog'
import { BankPanel } from './BankPanel'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { plannedText } from './planned-text'
import { SubscriptionDialog } from './SubscriptionDialog'
import { TransactionDialog } from './TransactionDialog'
import { YearAmountsDialog } from './YearAmountsDialog'

/** Una fila de la tabla: un movimiento apuntado, previsto o del banco. */
interface Row {
  id: string
  date: string
  type: TransactionType
  amount: number
  concept: string
  entity: string
  details: (string | false | null | undefined)[]
  /** Si suma en los totales. */
  counts: boolean
  /** Si falta decir qué es. */
  undecided?: boolean
  open: () => void
}

export function TransactionsPage() {
  const { transactions, subscriptions, movements } = useMoney()
  const [params] = useSearchParams()
  const [month, setMonth] = useState(() => params.get('mes') ?? localDate().slice(0, 7))
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [adding, setAdding] = useState<TransactionType | null>(null)
  const [repeated, setRepeated] = useState<Repeated | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [movement, setMovement] = useState<BankMovement | null>(null)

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
  const linked = new Map(movements.map((item) => [item.linkedTo, item]))
  const accounts = new Map(subscriptions.map(({ id, account }) => [id, ACCOUNT_LABELS[account]]))

  /** El banco del que se ha leído; si no, la cuenta de la suscripción o que se apuntó a mano. */
  const entityOf = (source: string | null, bank?: string): string => {
    if (bank) return bankLabel(bank)
    const [kind, id = ''] = source?.split(':') ?? []
    if (kind === 'charge') return accounts.get(id) ?? '—'
    return kind === 'share' ? '—' : 'A mano'
  }

  const recorded = transactions.filter(({ date }) => date.startsWith(month))
  const rows: Row[] = [
    ...planned.map((item) => ({
      ...item,
      entity: entityOf(item.source),
      details: ['Previsto', item.category, item.repeat && BILLING_CYCLES[item.repeat].label],
      counts: true
    })),
    ...recorded.map((item): Row => {
      const own = linked.get(item.id) ?? linked.get(item.source)
      const pending = unpaid.get(item.source ?? '') ?? 0
      const debt = owed.get(item.id) ?? 0
      return {
        ...item,
        entity: entityOf(item.source, own?.bank),
        details: [
          own && own.concept !== item.concept && own.concept,
          item.category,
          item.repeat && BILLING_CYCLES[item.repeat].label,
          pending > 0 && `Falta que te pague ${formatMoney(pending)}`,
          debt > 0 && `${item.debtor} te debe ${formatMoney(debt)}`
        ],
        counts: true,
        open: () => setEditing(item)
      }
    }),
    ...uncountedMovements({ transactions, subscriptions, movements })
      .filter((item) => item.movement.date.startsWith(month))
      .map(
        ({ movement: item, reason, undecided }): Row => ({
          ...item,
          entity: bankLabel(item.bank),
          details: [reason],
          counts: false,
          undecided,
          open: () => setMovement(item)
        })
      )
  ].sort((a, b) => b.date.localeCompare(a.date))
  const { income, expense, balance } = totalsOf(rows.filter(({ counts }) => counts))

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

      <BankPanel />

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

      {rows.length === 0 ? (
        <p className="hint">No hay movimientos en {monthName(month)}.</p>
      ) : (
        <table className="year-table movements">
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Movimiento</th>
              <th scope="col">Entidad</th>
              <th scope="col">Tipo</th>
              <th scope="col">Importe</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.counts ? undefined : 'uncounted'} onClick={row.open}>
                <td>{formatDate(row.date)}</td>
                <th scope="row">
                  <button>{row.concept}</button>
                  <small className={row.undecided ? 'undecided' : undefined}>
                    {row.details.filter(Boolean).join(' · ')}
                  </small>
                </th>
                <td>{row.entity}</td>
                <td>{TRANSACTION_TYPE_LABELS[row.type]}</td>
                <td className={row.type}>
                  {row.type === 'income' ? '+' : '−'}
                  {formatMoney(row.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {subscription && (
        <SubscriptionDialog subscription={subscription} onClose={() => setSubscription(null)} />
      )}
      {movement && (
        <BankMovementDialog movement={movement} onClose={() => setMovement(null)} />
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
