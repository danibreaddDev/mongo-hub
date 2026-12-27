import { Check, Clock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  debtSummary,
  memberCharges,
  nextCharge,
  peopleDebts,
  type MemberCharge
} from '@shared/debts'
import { formatDate } from '@shared/fields'
import { BILLING_CYCLES, formatMoney, type Member, type Subscription } from '@shared/money'
import { formatChargeDate } from './charge-date'
import { DebtPaymentDialog } from './DebtPaymentDialog'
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

/** Cobros que se ven sin desplegar el resto. */
const RECENT = 6

/** Los cobros de una persona, cada uno pagado o pendiente. */
function Charges({
  subscription,
  member,
  onPay
}: {
  subscription: Subscription
  member: Member
  onPay: (charge: string) => void
}) {
  const [all, setAll] = useState(false)
  const charges = memberCharges(subscription, member)
  // Lo pendiente se ve siempre, aunque sea antiguo.
  const visible = charges.filter((charge, index) => all || index < RECENT || charge.pending > 0)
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
      {visible.length < charges.length && (
        <button className="link" onClick={() => setAll(true)}>
          Ver los {charges.length} cobros
        </button>
      )}
    </div>
  )
}

export function DebtsPage() {
  const { subscriptions } = useMoney()
  const [editing, setEditing] = useState<{
    subscription: Subscription
    member: Member
    index?: number
    charge?: string
  } | null>(null)
  const people = peopleDebts(subscriptions)
  const summary = debtSummary(people)

  return (
    <>
      <header className="page-header">
        <h1>Te deben</h1>
      </header>

      {people.length === 0 ? (
        <div className="empty">
          <h2>No compartes ninguna suscripción</h2>
          <p>
            Abre una en <Link to="../suscripciones" relative="path">Suscripciones</Link> y añade a
            las personas que la pagan contigo para saber cuánto te debe cada una.
          </p>
        </div>
      ) : (
        <dl className="money-totals">
          <div>
            <dt>Total pendiente</dt>
            <dd>{formatMoney(summary?.total ?? 0)}</dd>
          </div>
        </dl>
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
            {person.items.map(({ subscription, member, debt }) => (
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
                  onPay={(charge) => setEditing({ subscription, member, charge })}
                />
                {member.payments.length > 0 && (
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

      {editing && <DebtPaymentDialog {...editing} onClose={() => setEditing(null)} />}
    </>
  )
}
