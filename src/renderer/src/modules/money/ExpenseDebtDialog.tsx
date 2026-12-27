import { useState } from 'react'
import { debtIncome } from '@shared/charges'
import type { ExpenseDebt } from '@shared/debts'
import { localDate } from '@shared/event-dates'
import { debtPaymentSchema, formatMoney } from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

interface ExpenseDebtDialogProps extends ExpenseDebt {
  onClose: () => void
}

/** Pago de una persona por un gasto que te debe. */
export function ExpenseDebtDialog({ transaction, debt, onClose }: ExpenseDebtDialogProps) {
  const { reload } = useMoney()
  // El mismo en cada intento, para no apuntarlo dos veces.
  const [paymentId] = useState(() => crypto.randomUUID())

  return (
    <EntityDialog
      title={`Apuntar pago de ${transaction.debtor}`}
      schema={debtPaymentSchema}
      onSave={async (payment) => {
        await moneyRepository.transactions.create(
          debtIncome(transaction, { ...payment, id: paymentId })
        )
        await reload()
      }}
      onClose={onClose}
    >
      {(errors) => (
        <>
          <p className="hint wide">
            {transaction.concept} · Debe {formatMoney(debt)}
          </p>
          <TextField
            label="Importe (€)"
            name="amount"
            inputMode="decimal"
            value={formatAmountInput(debt)}
            errors={errors}
          />
          <TextField
            label="Pagado el"
            name="date"
            type="date"
            value={localDate()}
            errors={errors}
          />
          <p className="hint wide">
            Se apunta como ingreso. Para corregirlo, edítalo o bórralo en Ingresos y gastos.
          </p>
        </>
      )}
    </EntityDialog>
  )
}
