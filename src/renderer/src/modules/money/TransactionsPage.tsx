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
import { initials, readableConcept, uncountedMovements } from '@shared/bank-movements'
import { localDate, shiftDay } from '@shared/event-dates'
import { expenseDebts } from '@shared/debts'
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
import { BankPanel } from './BankPanel'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { plannedText } from './planned-text'
import { SubscriptionDialog } from './SubscriptionDialog'
import { TransactionDialog } from './TransactionDialog'
import { YearAmountsDialog } from './YearAmountsDialog'

/** «Hoy», «Ayer» o el día, que el mes y el año ya se ven arriba. */
function dayText(date: string): string {
  const today = localDate()
  if (date === today) return 'Hoy'
  if (date === shiftDay(today, -1)) return 'Ayer'
  return new Date(`${date}T00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

/** Una fila de la lista: un movimiento apuntado, previsto o del banco. */
interface Row {
  id: string
  date: string
  type: TransactionType
  amount: number
  concept: string
  entity: string | undefined
  /** Lo que haya que saber, además del día y la entidad. */
  notes?: (string | false)[]
  /** Si suma en los totales. */
  counts: boolean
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
  const entityOf = (source: string | null, bank?: string): string | undefined => {
    if (bank) return bankLabel(bank)
    const [kind, id = ''] = source?.split(':') ?? []
    if (kind === 'charge') return accounts.get(id)
    return kind === 'share' ? undefined : 'A mano'
  }

  const recorded = transactions.filter(({ date }) => date.startsWith(month))
  const rows: Row[] = [
    ...planned.map((item) => ({
      ...item,
      entity: entityOf(item.source),
      notes: ['Previsto'],
      counts: true
    })),
    ...recorded.map((item): Row => {
      const own = linked.get(item.id) ?? linked.get(item.source)
      const pending = unpaid.get(item.source ?? '') ?? 0
      const debt = owed.get(item.id) ?? 0
      return {
        ...item,
        entity: entityOf(item.source, own?.bank),
        notes: [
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
        ({ movement: item, reason }): Row => ({
          ...item,
          entity: bankLabel(item.bank),
          notes: [reason],
          counts: false,
          open: () => setMovement(item)
        })
      )
  ].sort((a, b) => b.date.localeCompare(a.date))
  // Solo lo que se apuntó al llegar: un cobro unido a una suscripción no puede ser otra cosa.
  const fromBank = editing?.source?.startsWith('bank:') ? linked.get(editing.id) : undefined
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
        <ul className="movements">
          {rows.map((row) => (
            <li key={row.id}>
              <button className={row.counts ? undefined : 'uncounted'} onClick={row.open}>
                <span className="avatar" aria-hidden>
                  {initials(row.concept)}
                </span>
                <span className="name">
                  <strong>{readableConcept(row.concept)}</strong>
                  <small>
                    {[dayText(row.date), row.entity, ...(row.notes ?? [])].filter(Boolean).join(' · ')}
                  </small>
                </span>
                <b className={row.type}>
                  {row.type === 'income' ? '+' : '−'}
                  {formatMoney(row.amount)}
                </b>
              </button>
            </li>
          ))}
        </ul>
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
