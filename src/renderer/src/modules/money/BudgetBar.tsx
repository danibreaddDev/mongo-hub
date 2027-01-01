import { budgetState, type BudgetUse } from '@shared/budgets'
import { formatMoney } from '@shared/money'

/** Lo gastado y lo previsto frente al límite de una categoría. */
export function BudgetBar({ use }: { use: BudgetUse }) {
  const { budget, spent, planned, left } = use
  const total = Math.max(budget.amount, spent + planned)
  const width = (amount: number) => `${(amount / total) * 100}%`

  return (
    <div className={`budget-bar ${budgetState(use)}`}>
      <p>
        <strong>{budget.category}</strong>
        <span>
          <b>{formatMoney(spent)}</b> de {formatMoney(budget.amount)}
        </span>
      </p>
      <div className="track" aria-hidden>
        <div style={{ width: width(spent) }} />
        <div className="planned" style={{ width: width(planned) }} />
      </div>
      <small>
        {left < 0 ? `Te pasas ${formatMoney(-left)}` : `Te quedan ${formatMoney(left)}`}
        {planned > 0 && ` · Faltan por llegar ${formatMoney(planned)}`}
      </small>
    </div>
  )
}
