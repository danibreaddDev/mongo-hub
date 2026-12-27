import { z } from 'zod'
import { usualAmount, type Repeated } from '@shared/charges'
import { localDate } from '@shared/event-dates'
import { amount } from '@shared/money'
import { amountChanges, occurrencesOf } from '@shared/year-amounts'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { formatChargeDate } from './charge-date'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

const USUAL = 'usual'

interface YearAmountsDialogProps {
  transaction: Repeated
  year: number
  onClose: () => void
}

/** El importe de cada vez que toca un movimiento repetido en un año. */
export function YearAmountsDialog({ transaction, year, onClose }: YearAmountsDialogProps) {
  const { transactions, reload } = useMoney()
  const occurrences = occurrencesOf(transaction, transactions, year)
  const schema = z.object(
    Object.fromEntries([USUAL, ...occurrences.map(({ date }) => date)].map((key) => [key, amount]))
  )
  const today = localDate()

  return (
    <EntityDialog
      title={`${transaction.concept} en ${year}`}
      schema={schema}
      onSave={async ({ [USUAL]: usual, ...amounts }) => {
        for (const { id, input } of amountChanges(transaction, occurrences, usual!, amounts)) {
          await moneyRepository.transactions.update(id, input)
        }
        await reload()
      }}
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Importe habitual (€)"
            name={USUAL}
            inputMode="decimal"
            value={formatAmountInput(usualAmount(transaction))}
            errors={errors}
          />
          <p className="hint wide">
            Si lo cambias, se aplica a las fechas previstas. Si una fecha es distinta, cambia solo la
            suya: las demás siguen igual.
          </p>
          {occurrences.map(({ date, amount: value }) => (
            <TextField
              key={date}
              label={`${formatChargeDate(date)}${date > today ? ' · Previsto' : ''}`}
              name={date}
              inputMode="decimal"
              value={formatAmountInput(value)}
              errors={errors}
            />
          ))}
        </>
      )}
    </EntityDialog>
  )
}
