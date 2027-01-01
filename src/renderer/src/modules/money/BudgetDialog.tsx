import { sameCategory } from '@shared/categories'
import { budgetSchema, type Budget } from '@shared/money'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { formatAmountInput } from './amount'
import { useMoney } from './MoneyLayout'
import { moneyRepository } from './repository'
import { SUGGESTED_CATEGORIES } from './suggested-categories'

interface BudgetDialogProps {
  budget?: Budget
  /** Categoría y límite propuestos para uno nuevo. */
  category?: string
  usual?: number | null
  onClose: () => void
}

export function BudgetDialog({ budget, category, usual, onClose }: BudgetDialogProps) {
  const { transactions, budgets, reload } = useMoney()
  const used = transactions.flatMap((item) =>
    item.type === 'expense' && item.category ? [item.category] : []
  )

  return (
    <EntityDialog
      title={budget ? 'Cambiar límite' : 'Añadir límite'}
      schema={budgetSchema}
      removeLabel={budget?.category}
      removeNote="Tus gastos no cambian."
      onSave={async (input) => {
        // Una categoría solo tiene un límite: si ya existe, se cambia.
        const same = budgets.find((item) => sameCategory(item.category, input.category))
        const target = same ?? budget
        if (target) await moneyRepository.budgets.update(target.id, input)
        else await moneyRepository.budgets.create(input)
        if (budget && same && same.id !== budget.id) await moneyRepository.budgets.remove(budget.id)
        await reload()
      }}
      onRemove={
        budget &&
        (async () => {
          await moneyRepository.budgets.remove(budget.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Categoría"
            name="category"
            list="budget-categories"
            value={budget?.category ?? category}
            errors={errors}
          />
          <datalist id="budget-categories">
            {[...new Set([...used, ...SUGGESTED_CATEGORIES])].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <TextField
            label="Límite al mes (€)"
            name="amount"
            inputMode="decimal"
            value={formatAmountInput(budget?.amount ?? (usual ? Math.ceil(usual) : undefined))}
            errors={errors}
          />
          {!budget && usual ? (
            <p className="hint wide">
              Es lo que gastas de media al mes, redondeado. Bájalo si quieres ahorrar más.
            </p>
          ) : null}
        </>
      )}
    </EntityDialog>
  )
}
