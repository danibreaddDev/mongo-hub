import { categorizer } from '@shared/categories'
import { isManual, isShareDue, repeatAfterEdit, sharesOfCharge } from '@shared/charges'
import { expenseDebts } from '@shared/debts'
import { localDate } from '@shared/event-dates'
import {
  BILLING_CYCLES,
  formatMoney,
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
import { SUGGESTED_CATEGORIES } from './suggested-categories'

const REPEAT_LABELS = {
  '': 'No se repite',
  ...Object.fromEntries(
    Object.entries(BILLING_CYCLES).map(([cycle, { label }]) => [cycle, label])
  )
}

interface TransactionDialogProps {
  transaction?: Transaction
  type?: TransactionType
  /** Para los que llegan del banco: decir que son otra cosa, como un traspaso. */
  onReclassify?: () => void
  onClose: () => void
}

export function TransactionDialog({
  transaction,
  type = 'expense',
  onReclassify,
  onClose
}: TransactionDialogProps) {
  const { transactions, subscriptions, reload } = useMoney()
  const used = transactions.flatMap((item) => item.category ?? [])
  const categories = [...new Set([...used, ...SUGGESTED_CATEGORIES])]
  const people = new Set([
    ...subscriptions.flatMap((item) => item.members.map((member) => member.name)),
    ...transactions.flatMap((item) => item.debtor ?? [])
  ])
  const manual = isManual(transaction)
  const canBeOwed = manual && (transaction?.type ?? type) === 'expense'
  const owed = expenseDebts(transactions).find((item) => item.transaction.id === transaction?.id)
  const shares = transaction ? sharesOfCharge(transaction, transactions) : []
  const shareDue = transaction && isShareDue(transaction, transactions, subscriptions)
  const removeNotes = [
    shares.length > 0 && 'También se borrará la parte de cada persona en tus ingresos.',
    transaction?.repeat && 'También dejará de repetirse.',
    owed && `También se borrará lo que te deben: ${formatMoney(owed.debt)}.`
  ]

  return (
    <EntityDialog
      title={transaction ? 'Editar movimiento' : type === 'income' ? 'Añadir ingreso' : 'Añadir gasto'}
      schema={transactionSchema}
      removeLabel={transaction?.concept}
      removeNote={removeNotes.filter(Boolean).join(' ')}
      onSave={async (input) => {
        if (transaction) {
          await moneyRepository.transactions.update(transaction.id, {
            ...input,
            source: transaction.source,
            ...repeatAfterEdit(transaction, input)
          })
        } else await moneyRepository.transactions.create(input)
        await reload()
      }}
      onRemove={
        transaction && !shareDue
          ? async () => {
              for (const { id } of shares) await moneyRepository.transactions.remove(id)
              await moneyRepository.transactions.remove(transaction.id)
              await reload()
            }
          : undefined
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
            value={transaction && categorizer(transactions)(transaction)}
            errors={errors}
          />
          <datalist id="money-categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          {canBeOwed && (
            <>
              <TextField
                label="Te lo debe (opcional)"
                name="debtor"
                list="money-people"
                placeholder="Nombre de la persona"
                value={transaction?.debtor}
                errors={errors}
              />
              <datalist id="money-people">
                {[...people].map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <TextField
                label="Cuánto te debe (€)"
                name="debtAmount"
                inputMode="decimal"
                placeholder="Todo el importe"
                value={formatAmountInput(transaction?.debtAmount ?? undefined)}
                errors={errors}
              />
            </>
          )}
          {manual && (
            <>
              <SelectField
                label="Se repite"
                name="repeat"
                value={transaction?.repeat}
                options={REPEAT_LABELS}
                errors={errors}
              />
              <p className="hint wide">
                Si se repite, se apunta solo en cada fecha, también las que ya hayan pasado desde la
                que pongas. Si algún mes el importe es distinto, pulsa ese mes previsto o cámbialo en
                Previsión anual.
              </p>
            </>
          )}
          {shareDue && (
            <p className="hint wide">
              Es su parte de una suscripción compartida. Para quitarla, cambia las personas de la
              suscripción o borra el gasto de ese cobro.
            </p>
          )}
          {onReclassify && (
            <button type="button" className="secondary wide" onClick={onReclassify}>
              {transaction?.type === 'income'
                ? 'Es un traspaso o el pago de una deuda'
                : 'Es un traspaso entre mis cuentas'}
            </button>
          )}
          <NotesField label="Notas" name="notes" value={transaction?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
