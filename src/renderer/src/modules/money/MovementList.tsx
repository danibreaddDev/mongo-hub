import { bankLabel } from '@shared/bank'
import {
  initials,
  readableConcept,
  uncountedMovements,
  type BankData
} from '@shared/bank-movements'
import { pendingShares } from '@shared/charges'
import { expenseDebts } from '@shared/debts'
import { localDate, shiftDay } from '@shared/event-dates'
import {
  ACCOUNT_LABELS,
  formatMoney,
  type BankMovement,
  type Transaction,
  type TransactionType
} from '@shared/money'

/** Una fila de la lista: un movimiento apuntado, previsto o del banco. */
export interface MovementRow {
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

/** «Hoy», «Ayer», «Mañana» o el día. */
function dayText(date: string): string {
  const today = localDate()
  if (date === today) return 'Hoy'
  if (date === shiftDay(today, -1)) return 'Ayer'
  if (date === shiftDay(today, 1)) return 'Mañana'
  return new Date(`${date}T00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

/** Lo apuntado y lo del banco que no suma, sin orden. */
export function movementRows(
  data: BankData,
  open: { transaction: (item: Transaction) => void; movement: (item: BankMovement) => void }
): MovementRow[] {
  const { transactions, subscriptions, movements } = data
  const owed = new Map(
    expenseDebts(transactions).map(({ transaction, debt }) => [transaction.id, debt])
  )
  const unpaid = pendingShares(subscriptions)
  const linked = new Map(movements.map((item) => [item.linkedTo, item]))
  const accounts = new Map(subscriptions.map(({ id, account }) => [id, ACCOUNT_LABELS[account]]))

  /** El banco del que se ha leído; si no, la cuenta de la suscripción o que se apuntó a mano. */
  const entityOf = ({ id, source }: Transaction): string | undefined => {
    const own = linked.get(id) ?? linked.get(source)
    if (own) return bankLabel(own.bank)
    const [kind, subscription = ''] = source?.split(':') ?? []
    if (kind === 'charge') return accounts.get(subscription)
    return kind === 'share' ? undefined : 'A mano'
  }

  return [
    ...transactions.map((item): MovementRow => {
      const pending = unpaid.get(item.source ?? '') ?? 0
      const debt = owed.get(item.id) ?? 0
      return {
        ...item,
        entity: entityOf(item),
        notes: [
          pending > 0 && `Falta que te pague ${formatMoney(pending)}`,
          debt > 0 && `${item.debtor} te debe ${formatMoney(debt)}`
        ],
        counts: true,
        open: () => open.transaction(item)
      }
    }),
    ...uncountedMovements(data).map(
      ({ movement, name, reason }): MovementRow => ({
        ...movement,
        concept: name ?? movement.concept,
        entity: bankLabel(movement.bank),
        notes: [reason],
        counts: false,
        open: () => open.movement(movement)
      })
    )
  ]
}

export function MovementList({ rows }: { rows: MovementRow[] }) {
  return (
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
  )
}
