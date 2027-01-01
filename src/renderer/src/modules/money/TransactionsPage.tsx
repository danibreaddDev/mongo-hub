import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { BANKS } from '@shared/bank'
import { isRepeated, plannedCharges, plannedRepeats, type Repeated } from '@shared/charges'
import { localDate } from '@shared/event-dates'
import { accountOf } from '@shared/forecast'
import {
  ACCOUNT_LABELS,
  addMonths,
  formatMoney,
  totalsOf,
  type BankMovement,
  type Subscription,
  type Transaction,
  type TransactionType
} from '@shared/money'
import { BankMovementDialog } from './BankMovementDialog'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { MovementList, movementRows, type MovementRow } from './MovementList'
import { plannedText } from './planned-text'
import { SubscriptionDialog } from './SubscriptionDialog'
import { TransactionDialog } from './TransactionDialog'
import { TransferHint } from './TransferHint'
import { YearAmountsDialog } from './YearAmountsDialog'

/** Las cuentas por las que se filtra; lo demás es lo apuntado a mano o pagado de otra forma. */
const FILTERS = [
  ...Object.values(BANKS).map(({ label, account }) => ({ label, account: account as string })),
  { label: 'Otros', account: 'others' }
]
const filterOf = ({ account }: MovementRow): string =>
  FILTERS.find((item) => item.account === account)?.account ?? 'others'

export function TransactionsPage() {
  const { transactions, subscriptions, movements } = useMoney()
  const [params] = useSearchParams()
  const [month, setMonth] = useState(() => params.get('mes') ?? localDate().slice(0, 7))
  const [filter, setFilter] = useState<string | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [adding, setAdding] = useState<TransactionType | null>(null)
  const [repeated, setRepeated] = useState<Repeated | null>(null)
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [movement, setMovement] = useState<BankMovement | null>(null)

  const allPlanned: MovementRow[] = [
    ...subscriptions.flatMap((item) =>
      plannedCharges(item, month).map((charge) => ({
        ...charge,
        id: charge.source!,
        entity: ACCOUNT_LABELS[item.account],
        account: item.account,
        notes: ['Previsto'],
        counts: true,
        open: () => setSubscription(item)
      }))
    ),
    ...transactions.filter(isRepeated).flatMap((item) =>
      plannedRepeats(item, month).map((repeat) => ({
        ...repeat,
        id: `${item.id}:${repeat.date}`,
        entity: undefined,
        account: accountOf(item, { movements }),
        notes: ['Previsto'],
        counts: true,
        open: () => setRepeated(item)
      }))
    )
  ]
  const recorded = movementRows(
    { transactions, subscriptions, movements },
    { transaction: setEditing, movement: setMovement }
  )
  // De todos los meses, para que los botones no cambien al pasar de uno a otro.
  const used = new Set([...allPlanned, ...recorded].map(filterOf))
  const filters = FILTERS.filter(({ account }) => used.has(account) || account === filter)
  const isShown = (row: MovementRow) => filter === null || filterOf(row) === filter
  const planned = allPlanned.filter(isShown)
  const rows = [
    ...planned,
    ...recorded.filter((row) => row.date.startsWith(month) && isShown(row))
  ].sort((a, b) => b.date.localeCompare(a.date))
  // Solo lo que se apuntó al llegar: un cobro unido a una suscripción no puede ser otra cosa.
  const fromBank = editing?.source?.startsWith('bank:') ? movements.find(({ linkedTo }) => linkedTo === editing.id)
    : undefined
  const { income, expense, balance } = totalsOf(rows.filter(({ counts }) => counts))

  return (
    <>
      <header className="page-header">
        <h1>Movimientos</h1>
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

      {filters.length > 1 && (
        <div className="filters" role="group" aria-label="Filtrar por cuenta">
          {[{ label: 'Todas', account: null }, ...filters].map(({ label, account }) => (
            <button
              key={label}
              className="secondary"
              aria-pressed={filter === account}
              onClick={() => setFilter(account)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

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

      {filter === null && <TransferHint month={month} />}

      {rows.length === 0 ? (
        <p className="hint">
          No hay movimientos en {monthName(month)}
          {filter !== null && ' con este filtro'}.
        </p>
      ) : (
        <MovementList rows={rows} />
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
          onReclassify={
            fromBank &&
            (() => {
              setEditing(null)
              setMovement(fromBank)
            })
          }
          onClose={() => {
            setEditing(null)
            setAdding(null)
          }}
        />
      )}
    </>
  )
}
