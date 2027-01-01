import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { isRepeated, usualAmount, type Repeated } from '@shared/charges'
import { localDate } from '@shared/event-dates'
import { BILLING_CYCLES, formatMoney, sumAmounts, type TransactionType } from '@shared/money'
import { occurrencesOf } from '@shared/year-amounts'
import { yearSummary, type CategoryTotal } from '@shared/year-summary'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { plannedText } from './planned-text'
import { YearAmountsDialog } from './YearAmountsDialog'
import { YearChart } from './YearChart'

const percent = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 })

const shareText = (part: number, total: number): string =>
  part / total < 0.005 ? '<1 %' : percent.format(part / total)

const negative = (amount: number) => (amount < 0 ? 'negative' : undefined)

function Categories({
  title,
  type,
  items,
  total
}: {
  title: string
  type: TransactionType
  items: CategoryTotal[]
  total: number
}) {
  return (
    <section>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="hint">Nada este año.</p>
      ) : (
        <ul className="category-bars">
          {items.map(({ name, amount }) => (
            <li key={name}>
              <span>{name}</span>
              <span>
                <b>{formatMoney(amount)}</b> {shareText(amount, total)}
              </span>
              <div>
                <div className={type} style={{ width: `${(amount / items[0]!.amount) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function YearPage() {
  const { transactions, subscriptions } = useMoney()
  const [year, setYear] = useState(() => Number(localDate().slice(0, 4)))
  const [editing, setEditing] = useState<Repeated | null>(null)
  const fixed = transactions
    .filter(isRepeated)
    .filter(({ type }) => type === 'income')
    .map((item) => ({ item, occurrences: occurrencesOf(item, transactions, year) }))
    .filter(({ occurrences }) => occurrences.length > 0)
  const summary = yearSummary(transactions, subscriptions, year)
  const { income, expense, balance, months, categories } = summary
  const planned = plannedText(summary.planned)

  return (
    <>
      <header className="page-header">
        <h1>Previsión anual</h1>
      </header>

      <div className="month year">
        <button className="secondary" aria-label="Año anterior" onClick={() => setYear(year - 1)}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2 aria-live="polite">{year}</h2>
        <button className="secondary" aria-label="Año siguiente" onClick={() => setYear(year + 1)}>
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      {income === 0 && expense === 0 ? (
        <p className="hint">No hay movimientos en {year}.</p>
      ) : (
        <>
          <dl className="money-totals">
            <div>
              <dt>Ingresos</dt>
              <dd>{formatMoney(income)}</dd>
            </div>
            <div>
              <dt>Gastos</dt>
              <dd>{formatMoney(expense)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd className={negative(balance)}>{formatMoney(balance)}</dd>
            </div>
            {income > 0 && (
              <div>
                <dt>Gastas de lo que ingresas</dt>
                <dd>{percent.format(expense / income)}</dd>
              </div>
            )}
          </dl>
          {planned && <p className="hint">Los totales incluyen lo previsto: {planned}.</p>}

          <YearChart months={months} />

          <div className="money-columns">
            <Categories
              title="En qué gastas"
              type="expense"
              items={categories.expense}
              total={expense}
            />
            <Categories
              title="De dónde ingresas"
              type="income"
              items={categories.income}
              total={income}
            />
          </div>

          {fixed.length > 0 && (
            <section className="fixed-income">
              <h3>Ingresos fijos</h3>
              <ul className="debts">
                {fixed.map(({ item, occurrences }) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.concept}</strong>
                      <small>
                        {BILLING_CYCLES[item.repeat].label} · Habitual:{' '}
                        {formatMoney(usualAmount(item))}
                      </small>
                    </div>
                    <b>
                      {formatMoney(sumAmounts(occurrences))} en {year}
                    </b>
                    <button
                      className="secondary"
                      aria-label={`Cambiar importes de ${item.concept}`}
                      onClick={() => setEditing(item)}
                    >
                      Cambiar importes
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <table className="year-table">
            <caption>Mes a mes</caption>
            <thead>
              <tr>
                <th scope="col">Mes</th>
                <th scope="col">Ingresos</th>
                <th scope="col">Gastos</th>
                <th scope="col">Balance</th>
              </tr>
            </thead>
            <tbody>
              {months.map((item) => (
                <tr key={item.month}>
                  <th scope="row">
                    <Link to={`../movimientos?mes=${item.month}`} relative="path">
                      {monthName(item.month).split(' ')[0]}
                    </Link>
                  </th>
                  <td>{formatMoney(item.income)}</td>
                  <td>{formatMoney(item.expense)}</td>
                  <td className={negative(item.balance)}>{formatMoney(item.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {editing && (
        <YearAmountsDialog transaction={editing} year={year} onClose={() => setEditing(null)} />
      )}
    </>
  )
}
