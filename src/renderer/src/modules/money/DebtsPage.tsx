import { Check, Clock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  debtSummary,
  memberCharges,
  nextCharge,
  peopleDebts,
  type ExpenseDebt,
  type MemberCharge
} from '@shared/debts'
import { formatDate } from '@shared/fields'
import { BILLING_CYCLES, formatMoney, type Member, type Subscription } from '@shared/money'
import { formatChargeDate } from './charge-date'
import { DebtPaymentDialog } from './DebtPaymentDialog'
import { ExpenseDebtDialog } from './ExpenseDebtDialog'
import { useMoney } from './MoneyLayout'

const debtText = (debt: number): string =>
  debt > 0
    ? `Debe ${formatMoney(debt)}`
    : debt < 0
      ? `Tiene ${formatMoney(-debt)} a favor`
      : 'Al día'

const termsText = (subscription: Subscription, member: Member): string => {
  if (subscription.status === 'cancelled') return 'Suscripción cancelada'
  if (member.share === 0) return 'Ya no participa'
  const cycle = BILLING_CYCLES[subscription.cycle].label.toLowerCase()
  const next = nextCharge(subscription, member)
  return `${formatMoney(member.share)} ${cycle} · Próximo cobro: ${formatDate(next)}`
}

const chargeText = ({ amount, pending }: MemberCharge): string => {
  if (pending === 0) return 'Pagado'
  return pending < amount ? `Faltan ${formatMoney(pending)}` : 'Pendiente'
}

/** Cobros que se ven, al mostrar también lo pagado, sin desplegar el resto. */
const RECENT = 6

/** Los cobros pendientes de una persona y, si se pide, también los pagados. */
function Charges({
  subscription,
  member,
  settled,
  onPay
}: {
  subscription: Subscription
  member: Member
  settled: boolean
  onPay: (charge: string) => void
}) {
  const [all, setAll] = useState(false)
  const charges = memberCharges(subscription, member)
  const visible = charges.filter(
    (charge, index) => charge.pending > 0 || (settled && (all || index < RECENT))
  )
  if (charges.length === 0) return <p className="hint">Aún no ha habido ningún cobro.</p>
  return (
    <div className="charges">
      <ul>
        {visible.map((charge) => (
          <li key={charge.date} className={charge.pending > 0 ? 'pending' : undefined}>
            {charge.pending > 0 ? (
              <Clock size={16} aria-hidden />
            ) : (
              <Check size={16} aria-hidden />
            )}
            <span>{formatChargeDate(charge.date)}</span>
            <span>{formatMoney(charge.amount)}</span>
            <strong>{chargeText(charge)}</strong>
            {charge.pending > 0 && (
              <button
                className="link"
                aria-label={`Marcar pagado el cobro del ${formatChargeDate(charge.date)} de ${member.name} por ${subscription.name}`}
                onClick={() => onPay(charge.date)}
              >
                Marcar pagado
              </button>
            )}
          </li>
        ))}
      </ul>
      {settled && visible.length < charges.length && (
        <button className="link" onClick={() => setAll(true)}>
          Ver los {charges.length} cobros
        </button>
      )}
    </div>
  )
}

export function DebtsPage() {
  const { subscriptions, transactions } = useMoney()
  const [editing, setEditing] = useState<{
    subscription: Subscription
    member: Member
    index?: number
    charge?: string
  } | null>(null)
  const [paying, setPaying] = useState<ExpenseDebt | null>(null)
  const [settled, setSettled] = useState(false)
  const all = peopleDebts(subscriptions, transactions)
  const summary = debtSummary(all)
  const people = settled ? all : all.filter((person) => person.total > 0)
  const hasSettled = all.some(
    ({ total, items }) =>
      total <= 0 || items.some(({ debt, member }) => debt === 0 || member.payments.length > 0)
  )

  return (
    <>
      <header className="page-header">
        <h1>Te deben</h1>
      </header>

      {summary ? (
        <dl className="money-totals">
          <div>
            <dt>Total pendiente</dt>
            <dd>{formatMoney(summary.total)}</dd>
          </div>
        </dl>
      ) : (
        <div className="empty">
          <h2>Nadie te debe nada</h2>
          <p>
            Para apuntar una deuda, añade un gasto en{' '}
            <Link to="../movimientos" relative="path">
              Ingresos y gastos
            </Link>{' '}
            y escribe quién te lo debe, o añade personas a una de tus{' '}
            <Link to="../suscripciones" relative="path">
              Suscripciones
            </Link>
            .
          </p>
        </div>
      )}

      {people.map((person) => (
        <section key={person.name} className="person">
          <div className="section-header">
            <h2>{person.name}</h2>
            <strong className={person.total > 0 ? 'owes' : undefined}>
              {debtText(person.total)}
            </strong>
          </div>
          <ul className="debts">
            {person.expenses.map((expense) => (
              <li key={expense.transaction.id}>
                <div>
                  <strong>{expense.transaction.concept}</strong>
                  <small>
                    {[
                      `Gasto del ${formatDate(expense.transaction.date)}`,
                      expense.transaction.category
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </div>
                <b>{debtText(expense.debt)}</b>
                <button
                  className={expense.debt > 0 ? 'primary' : 'secondary'}
                  aria-label={`Apuntar pago de ${person.name} por ${expense.transaction.concept}`}
                  onClick={() => setPaying(expense)}
                >
                  Apuntar pago
                </button>
              </li>
            ))}
            {person.items
              .filter(({ debt }) => settled || debt !== 0)
              .map(({ subscription, member, debt }) => (
                <li key={`${subscription.id}-${member.id}`}>
                  <div>
                    <strong>{subscription.name}</strong>
                    <small>{termsText(subscription, member)}</small>
                  </div>
                  <b>{debtText(debt)}</b>
                  <button
                    className={debt > 0 ? 'primary' : 'secondary'}
                    aria-label={`Apuntar pago de ${member.name} por ${subscription.name}`}
                    onClick={() => setEditing({ subscription, member })}
                  >
                    Apuntar pago
                  </button>
                  <Charges
                    subscription={subscription}
                    member={member}
                    settled={settled}
                    onPay={(charge) => setEditing({ subscription, member, charge })}
                  />
                  {settled && member.payments.length > 0 && (
                    <details>
                      <summary>
                        Pagos ({member.payments.length}), el último el{' '}
                        {formatDate(member.payments[0]!.date)}
                      </summary>
                      <ul>
                        {member.payments.map((payment, index) => (
                          <li key={index}>
                            <button
                              className="link"
                              onClick={() => setEditing({ subscription, member, index })}
                            >
                              {formatDate(payment.date)}: {formatMoney(payment.amount)}
                              {payment.charge && ` (cobro del ${formatChargeDate(payment.charge)})`}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}

      {hasSettled && (
        <button className="link" onClick={() => setSettled(!settled)}>
          {settled ? 'Ver solo lo pendiente' : 'Ver también lo ya pagado'}
        </button>
      )}

      {paying && <ExpenseDebtDialog {...paying} onClose={() => setPaying(null)} />}
      {editing && <DebtPaymentDialog {...editing} onClose={() => setEditing(null)} />}
    </>
  )
}
