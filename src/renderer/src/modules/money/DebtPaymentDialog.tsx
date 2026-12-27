import { memberCharges, memberDebt } from '@shared/debts'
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
  const { reload } = useMoney()
  const payment = index === undefined ? undefined : member.payments[index]
  const debt = memberDebt(subscription, member)
  const charges = memberCharges(subscription, member)
  const pending = charge ? charges.find(({ date }) => date === charge)!.pending : debt
  const chargeOptions = Object.fromEntries([
    ['', 'Lo más antiguo pendiente'],
    ...charges
      .filter((item) => item.pending > 0 || item.date === payment?.charge)
      .map(({ date }) => [date, formatChargeDate(date)])
  ])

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
      onSave={(input) =>
        save(
          (index === undefined
            ? [...member.payments, input]
            : member.payments.with(index, input)
          ).sort((a, b) => b.date.localeCompare(a.date))
        )
      }
      onRemove={
        index === undefined ? undefined : () => save(member.payments.toSpliced(index, 1))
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
