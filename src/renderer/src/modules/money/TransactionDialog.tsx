import { localDate } from '@shared/event-dates'
import {
  TRANSACTION_TYPE_LABELS,
  transactionSchema,
  type Transaction,
  type TransactionType
} from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, SelectField, TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

const SUGGESTED_CATEGORIES = [
  'Casa',
  'Comida',
  'Coche',
  'Ocio',
  'Ropa',
  'Salud',
  'Suscripciones',
  'Nómina'
]

interface TransactionDialogProps {
  transaction?: Transaction
  type?: TransactionType
  onClose: () => void
}

export function TransactionDialog({
  transaction,
  type = 'expense',
  onClose
}: TransactionDialogProps) {
  const { transactions, reload } = useMoney()
  const used = transactions.flatMap((item) => item.category ?? [])
  const categories = [...new Set([...used, ...SUGGESTED_CATEGORIES])]

  return (
    <EntityDialog
      title={transaction ? 'Editar movimiento' : type === 'income' ? 'Añadir ingreso' : 'Añadir gasto'}
      schema={transactionSchema}
      removeLabel={transaction?.concept}
      onSave={async (input) => {
        if (transaction) await moneyRepository.transactions.update(transaction.id, input)
        else await moneyRepository.transactions.create(input)
        await reload()
      }}
      onRemove={
        transaction &&
        (async () => {
          await moneyRepository.transactions.remove(transaction.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Concepto"
            name="concept"
            value={transaction?.concept}
            errors={errors}
            wide
          />
          <SelectField
            label="Tipo"
            name="type"
            value={transaction?.type ?? type}
            options={TRANSACTION_TYPE_LABELS}
            errors={errors}
          />
          <TextField
            label="Importe (€)"
            name="amount"
            inputMode="decimal"
            value={formatAmountInput(transaction?.amount)}
            errors={errors}
          />
          <TextField
            label="Fecha"
            name="date"
            type="date"
            value={transaction?.date ?? localDate()}
            errors={errors}
          />
          <TextField
            label="Categoría"
            name="category"
            list="money-categories"
            value={transaction?.category}
            errors={errors}
          />
          <datalist id="money-categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <NotesField label="Notas" name="notes" value={transaction?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
