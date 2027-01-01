import { z } from 'zod'
import {
  debtChoices,
  IGNORED,
  resolveMovement,
  type Resolution
} from '@shared/bank-movements'
import { formatDate, optionalText } from '@shared/fields'
import { formatMoney, type BankMovement } from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { SelectField, TextField } from '../../components/Field'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'

const schema = z.object({ choice: z.string(), category: optionalText() })

/** Cambia qué es un movimiento del banco. */
export function BankMovementDialog({
  movement,
  onClose
}: {
  movement: BankMovement
  onClose: () => void
}) {
  const { transactions, subscriptions, movements, reload } = useMoney()
  const income = movement.type === 'income'
  const debts = income ? debtChoices({ transactions, subscriptions }) : []
  const categories = [...new Set(transactions.flatMap((item) => item.category ?? []))]
  const isIgnored = movement.linkedTo === IGNORED
  /** Como se apuntó solo, si se apuntó. */
  const recorded = transactions.find(({ id }) => id === movement.linkedTo)

  const resolutionOf = (choice: string, category: string | null): Resolution => {
    if (choice === 'new') return { kind: 'new', category, chosen: true }
    if (choice === 'ignore') return { kind: 'ignore' }
    return debts[Number(choice)]!.resolve(movement.amount)
  }

  return (
    <EntityDialog
      title="¿Qué es este movimiento?"
      schema={schema}
      onSave={async ({ choice, category }) => {
        if (recorded && choice === 'new') return
        await resolveMovement(
          moneyRepository,
          { transactions: [...transactions], subscriptions: [...subscriptions], movements: [...movements] },
          movement,
          resolutionOf(choice, category)
        )
        await reload()
      }}
      onClose={onClose}
    >
      {(errors) => (
        <>
          <p className="wide">
            <strong>{movement.concept}</strong>
            <br />
            <span className="hint">
              {formatDate(movement.date)} · {income ? '+' : '−'}
              {formatMoney(movement.amount)}
            </span>
          </p>
          <SelectField
            label="Es"
            name="choice"
            value={recorded || isIgnored ? 'ignore' : 'new'}
            options={{
              new: income ? 'Un ingreso' : 'Un gasto',
              ignore: 'Un traspaso entre mis cuentas: no sumarlo',
              ...Object.fromEntries(
                debts.map(({ name, concept, debt }, index) => [
                  index,
                  `${name} te paga ${concept} (debe ${formatMoney(debt)})`
                ])
              )
            }}
            errors={errors}
            wide
          />
          {!recorded && (
            <>
              <TextField
                label="Categoría (opcional)"
                name="category"
                list="bank-categories"
                errors={errors}
                wide
              />
              <datalist id="bank-categories">
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </>
          )}
          <p className="hint wide">
            La próxima vez que llegue uno con el mismo concepto se hará lo mismo, salvo que sea el
            pago de una persona.
          </p>
        </>
      )}
    </EntityDialog>
  )
}
