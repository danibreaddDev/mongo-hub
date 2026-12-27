import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { debtSummary, peopleDebts, totalOwed } from '@shared/debts'
import { formatDate } from '@shared/fields'
import {
  ACCOUNT_LABELS,
  BILLING_CYCLES,
  formatMoney,
  monthlyCost,
  nextPayment,
  paymentReminders,
  remindersByAccount,
  sharesOf,
  yearlyCost,
  type AccountReminder,
  type Subscription
} from '@shared/money'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'
import { SubscriptionDialog } from './SubscriptionDialog'

export function SubscriptionsPage() {
  const { subscriptions, transactions } = useMoney()
  const [editing, setEditing] = useState<Subscription | 'new' | null>(null)

  const active = subscriptions
    .filter((subscription) => subscription.status === 'active')
    .sort((a, b) => nextPayment(a).localeCompare(nextPayment(b)))
  const cancelled = subscriptions
    .filter((subscription) => subscription.status === 'cancelled')
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))

  const mine = active.map((item) => ({ ...item, amount: item.amount - sharesOf(item.members) }))
  const debts = debtSummary(peopleDebts(subscriptions, transactions))

  return (
    <>
      <header className="page-header">
        <h1>
          Suscripciones <span className="count">{active.length}</span>
        </h1>
        <button className="primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden /> Añadir suscripción
        </button>
      </header>

      {remindersByAccount(paymentReminders(subscriptions)).map((group) => (
        <ReminderNotice key={group.account} group={group} />
      ))}

      {debts && (
        <div className="notice">
          <p>
            <strong>{debts.title}</strong>
            <br />
            {debts.detail}
          </p>
          <Link to="../deudas" relative="path">
            Ver quién te debe
          </Link>
        </div>
      )}

      {subscriptions.length === 0 && (
        <div className="empty">
          <h2>Aún no hay ninguna suscripción</h2>
          <p>Añádelas y te avisaremos antes de cada cobro para que tengas el dinero listo.</p>
        </div>
      )}

      {active.length > 0 && (
        <>
          <dl className="money-totals">
            <div>
              <dt>Media al mes</dt>
              <dd>{formatMoney(monthlyCost(active))}</dd>
            </div>
            <div>
              <dt>Al año</dt>
              <dd>{formatMoney(yearlyCost(active))}</dd>
            </div>
            {active.some((item) => sharesOf(item.members) > 0) && (
              <div>
                <dt>Tu parte al mes</dt>
                <dd>{formatMoney(monthlyCost(mine))}</dd>
              </div>
            )}
          </dl>
          <SubscriptionList items={active} onEdit={setEditing} />
        </>
      )}

      {cancelled.length > 0 && (
        <section>
          <h2>
            Canceladas <span className="count">{cancelled.length}</span>
          </h2>
          <SubscriptionList items={cancelled} onEdit={setEditing} />
        </section>
      )}

      {editing && (
        <SubscriptionDialog
          subscription={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function SubscriptionList({
  items,
  onEdit
}: {
  items: Subscription[]
  onEdit: (subscription: Subscription) => void
}) {
  return (
    <ul className="money-list">
      {items.map((item) => {
        const next = nextPayment(item)
        const owed = totalOwed([item])
        const details = [
          item.status === 'active' && `Próximo cobro: ${formatDate(next)}`,
          ACCOUNT_LABELS[item.account],
          item.status === 'active' && item.readyFor === next && 'Dinero listo',
          item.members.length > 0 &&
            `Con ${item.members.map((member) => member.name).join(', ')}`,
          owed > 0 && `Te deben ${formatMoney(owed)}`
        ]
        return (
          <li key={item.id}>
            <button onClick={() => onEdit(item)}>
              <span>
                <strong>{item.name}</strong>
                <small>{details.filter(Boolean).join(' · ')}</small>
              </span>
              <span className="price">
                <b>{formatMoney(item.amount)}</b>
                <small>{BILLING_CYCLES[item.cycle].label}</small>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Aviso de los próximos cobros de una cuenta, hasta marcar que el dinero está listo. */
function ReminderNotice({ group }: { group: AccountReminder }) {
  const { reload } = useMoney()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const markReady = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await Promise.all(
        group.reminders.map(({ subscription, date }) => {
          const { id, createdAt: _created, updatedAt: _updated, ...input } = subscription
          return moneyRepository.subscriptions.update(id, { ...input, readyFor: date })
        })
      )
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
    await reload()
    setBusy(false)
  }

  return (
    <div className="notice">
      <p>
        <strong>{group.title}</strong>
        <br />
        {group.detail}
        {failed && (
          <span className="field-error" role="alert">
            <br />
            No se ha podido guardar. Inténtalo de nuevo.
          </span>
        )}
      </p>
      <button className="primary" disabled={busy} onClick={() => void markReady()}>
        {group.account === 'revolut' ? 'Ya he ingresado' : 'Entendido'}
      </button>
    </div>
  )
}
