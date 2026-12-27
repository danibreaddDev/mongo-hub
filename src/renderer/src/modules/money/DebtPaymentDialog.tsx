import { useState } from 'react'
import { isCovered, paymentIncome } from '@shared/charges'
import { memberCharges, memberDebt, uncoveredPayments } from '@shared/debts'
import { localDate } from '@shared/event-dates'
import {
  debtPaymentSchema,
  formatMoney,
  type DebtPayment,
  type Member,
  type Subscription
} from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { SelectField, TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { formatChargeDate } from './charge-date'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

interface DebtPaymentDialogProps {
  subscription: Subscription
  member: Member
  /** Posición del pago que se edita; sin ella, se apunta uno nuevo. */
  index?: number
  /** Cobro que se marca como pagado. */
  charge?: string
  onClose: () => void
}

/** Pago de una persona por su parte de una suscripción. */
export function DebtPaymentDialog({
  subscription,
  member,
  index,
  charge,
  onClose
}: DebtPaymentDialogProps) {
  const { transactions, reload } = useMoney()
  // El mismo en cada intento: si falla a medias, reintentar no lo duplica.
  const [newId] = useState(() => crypto.randomUUID())
  const payment = index === undefined ? undefined : member.payments[index]
  const debt = memberDebt(subscription, member)
  const charges = memberCharges(subscription, member)
  const savedIncome =
    payment?.id && transactions.find((item) => item.source === `payment:${payment.id}`)
  const pending = charge ? charges.find(({ date }) => date === charge)!.pending : debt
  const chargeOptions = Object.fromEntries([
    ['', 'Lo más antiguo pendiente'],
    ...charges
      .filter((item) => item.pending > 0 || item.date === payment?.charge)
      .map(({ date }) => [date, formatChargeDate(date)])
  ])

  /** El ingreso se guarda antes: si algo falla, reintentar completa lo que falte. */
  const save = async (payments: DebtPayment[]) => {
    const { id, createdAt: _created, updatedAt: _updated, ...input } = subscription
    await moneyRepository.subscriptions.update(id, {
      ...input,
      members: input.members.map((other) =>
        other.id === member.id ? { ...other, payments } : other
      )
    })
    await reload()
  }

  return (
    <EntityDialog
      title={`${payment ? 'Editar pago' : 'Apuntar pago'} de ${member.name}`}
      schema={debtPaymentSchema}
      removeLabel={payment && `Pago de ${formatMoney(payment.amount)}`}
      onSave={async (input) => {
        const next = { ...input, id: payment ? payment.id : newId }
        const payments = (
          index === undefined ? [...member.payments, next] : member.payments.with(index, next)
        ).toSorted((a, b) => b.date.localeCompare(a.date))
        // Lo que ya entró como ingreso el día del cobro no se apunta otra vez.
        const amount =
          uncoveredPayments(
            subscription,
            { ...member, payments },
            isCovered(transactions, subscription.id, member.id)
          ).get(next.id ?? '') ?? 0
        const income = paymentIncome(subscription, member, { ...next, amount })
        if (income) {
          const current = payment ? transactions : await moneyRepository.transactions.list()
          const saved = current.find((item) => item.source === income.source)
          if (saved && amount > 0) {
            const { id, createdAt: _created, updatedAt: _updated, ...rest } = saved
            await moneyRepository.transactions.update(id, { ...rest, amount, date: income.date })
          } else if (saved) {
            await moneyRepository.transactions.remove(saved.id)
          } else if (amount > 0) {
            await moneyRepository.transactions.create(income)
          }
        }
        await save(payments)
      }}
      removeNote={savedIncome ? 'También se borrará de tus ingresos.' : undefined}
      onRemove={
        payment &&
        (async () => {
          if (savedIncome) await moneyRepository.transactions.remove(savedIncome.id)
          await save(member.payments.toSpliced(index!, 1))
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <p className="hint wide">
            {subscription.name}
            {debt > 0 && ` · Debe ${formatMoney(debt)}`}
          </p>
          <TextField
            label="Importe (€)"
            name="amount"
            inputMode="decimal"
            value={formatAmountInput(payment?.amount ?? (pending > 0 ? pending : undefined))}
            errors={errors}
          />
          <TextField
            label="Pagado el"
            name="date"
            type="date"
            value={payment?.date ?? localDate()}
            errors={errors}
          />
          <SelectField
            label="Cobro que paga"
            name="charge"
            value={payment?.charge ?? charge}
            options={chargeOptions}
            errors={errors}
            wide
          />
        </>
      )}
    </EntityDialog>
  )
}
