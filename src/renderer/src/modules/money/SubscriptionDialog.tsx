import { recordingStart } from '@shared/charges'
import { carryDebts, totalOwed } from '@shared/debts'
import {
  ACCOUNT_LABELS,
  BILLING_CYCLES,
  DEFAULT_REMINDER_DAYS,
  SUBSCRIPTION_STATUS_LABELS,
  formatMoney,
  subscriptionSchema,
  type Subscription
} from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, SelectField, TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { MembersField } from './MembersField'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

const CYCLE_LABELS = Object.fromEntries(
  Object.entries(BILLING_CYCLES).map(([cycle, { label }]) => [cycle, label])
)

interface SubscriptionDialogProps {
  subscription?: Subscription
  onClose: () => void
}

export function SubscriptionDialog({ subscription, onClose }: SubscriptionDialogProps) {
  const { reload } = useMoney()
  const owed = subscription ? totalOwed([subscription]) : 0

  return (
    <EntityDialog
      title={subscription ? 'Editar suscripción' : 'Añadir suscripción'}
      schema={subscriptionSchema}
      removeLabel={subscription?.name}
      removeNote={owed > 0 ? `También se borrará lo que te deben: ${formatMoney(owed)}.` : undefined}
      onSave={async (input) => {
        if (subscription) {
          // Con otro importe o en otra cuenta, el dinero preparado puede no servir.
          const sameMoney =
            input.amount === subscription.amount && input.account === subscription.account
          await moneyRepository.subscriptions.update(subscription.id, {
            ...input,
            members: carryDebts(subscription, input),
            readyFor: sameMoney ? subscription.readyFor : null,
            recordedUntil: recordingStart(subscription, input.status)
          })
        } else {
          await moneyRepository.subscriptions.create({ ...input, recordedUntil: recordingStart() })
        }
        await reload()
      }}
      onRemove={
        subscription &&
        (async () => {
          await moneyRepository.subscriptions.remove(subscription.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Nombre"
            name="name"
            value={subscription?.name}
            errors={errors}
            wide
          />
          <TextField
            label="Importe (€)"
            name="amount"
            inputMode="decimal"
            value={formatAmountInput(subscription?.amount)}
            errors={errors}
          />
          <SelectField
            label="Se cobra"
            name="cycle"
            value={subscription?.cycle ?? 'monthly'}
            options={CYCLE_LABELS}
            errors={errors}
          />
          <TextField
            label="Fecha de un cobro (pasado o próximo)"
            name="billingDate"
            type="date"
            value={subscription?.billingDate}
            errors={errors}
          />
          <SelectField
            label="Se paga con"
            name="account"
            value={subscription?.account ?? 'revolut'}
            options={ACCOUNT_LABELS}
            errors={errors}
          />
          <TextField
            label="Avisar con antelación (días)"
            name="reminderDays"
            inputMode="numeric"
            value={subscription?.reminderDays ?? DEFAULT_REMINDER_DAYS}
            errors={errors}
          />
          <SelectField
            label="Estado"
            name="status"
            value={subscription?.status ?? 'active'}
            options={SUBSCRIPTION_STATUS_LABELS}
            errors={errors}
          />
          <MembersField subscription={subscription} error={errors.members} />
          <p className="hint wide">
            A partir de hoy, cada cobro se apunta solo como gasto y la parte de cada persona, como
            ingreso, en Ingresos y gastos.
          </p>
          <NotesField label="Notas" name="notes" value={subscription?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
