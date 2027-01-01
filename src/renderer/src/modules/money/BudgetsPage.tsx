import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { monthPlan, SUGGESTED_BUDGETS, usualSpending } from '@shared/budgets'
import { sameCategory } from '@shared/categories'
import { localDate } from '@shared/event-dates'
import { addMonths, formatMoney, type Budget, type Transaction } from '@shared/money'
import { BudgetBar } from './BudgetBar'
import { BudgetDialog } from './BudgetDialog'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { MovementList, movementRows } from './MovementList'
import { TransactionDialog } from './TransactionDialog'

type Editing = { budget?: Budget; category?: string; usual?: number | null }

export function BudgetsPage() {
  const data = useMoney()
  const [month, setMonth] = useState(() => localDate().slice(0, 7))
  const [editing, setEditing] = useState<Editing | null>(null)
  const [transaction, setTransaction] = useState<Transaction | null>(null)
  const { uses, uncategorized, income, savings } = monthPlan(data, data.budgets, month)
  const missing = SUGGESTED_BUDGETS.filter(
    (category) => !data.budgets.some((budget) => sameCategory(budget.category, category))
  )

  const rows = movementRows(data, { transaction: setTransaction, movement: () => {} })
  const rowsOf = (items: Transaction[]) => {
    const ids = new Set(items.map(({ id }) => id))
    return rows.filter(({ id }) => ids.has(id))
  }

  return (
    <>
      <header className="page-header">
        <h1>Límites</h1>
        <button className="primary" onClick={() => setEditing({})}>
          <Plus size={18} aria-hidden /> Añadir límite
        </button>
      </header>

      <div className="month">
        <button
          className="secondary"
          aria-label="Mes anterior"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2 aria-live="polite">{monthName(month)}</h2>
        <button
          className="secondary"
          aria-label="Mes siguiente"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      {uses.length > 0 && (
        <div className="balance summary-section">
          <p>Ahorro del mes si cumples tus límites</p>
          <strong className={savings < 0 ? 'negative' : undefined}>{formatMoney(savings)}</strong>
          <p className="hint">
            {income > 0
              ? `Ingresos de ${formatMoney(income)}, con los previstos, menos los límites enteros y lo que gastas en lo demás. Lo que aún gastes fuera de ellos lo bajará.`
              : 'Este mes no hay ingresos apuntados ni previstos. Si tu nómina se repite, márcalo en su movimiento y contará desde el principio.'}
          </p>
        </div>
      )}

      <ul className="budgets summary-section">
        {uses.map((use) => (
          <li key={use.budget.id}>
            <div>
              <BudgetBar use={use} />
              <button
                className="secondary"
                aria-label={`Cambiar el límite de ${use.budget.category}`}
                onClick={() => setEditing({ budget: use.budget })}
              >
                Cambiar
              </button>
            </div>
            {use.expenses.length > 0 && (
              <details>
                <summary>Ver gastos ({use.expenses.length})</summary>
                <MovementList rows={rowsOf(use.expenses)} />
              </details>
            )}
          </li>
        ))}
        {missing.map((category) => {
          const usual = usualSpending(data, category)
          return (
            <li key={category}>
              <div>
                <p>
                  <strong>{category}</strong>
                  <br />
                  <span className="hint">
                    {usual ? `Gastas unos ${formatMoney(usual)} al mes` : 'Sin límite todavía'}
                  </span>
                </p>
                <button className="secondary" onClick={() => setEditing({ category, usual })}>
                  Poner límite
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {uncategorized.length > 0 && (
        <section>
          <h2>Sin clasificar ({uncategorized.length})</h2>
          <p className="hint">
            No cuentan en ningún límite. Pulsa uno para ponerle categoría: los que tengan el mismo
            nombre se clasificarán igual.
          </p>
          <MovementList rows={rowsOf(uncategorized)} />
        </section>
      )}

      {editing && <BudgetDialog {...editing} onClose={() => setEditing(null)} />}
      {transaction && (
        <TransactionDialog transaction={transaction} onClose={() => setTransaction(null)} />
      )}
    </>
  )
}
