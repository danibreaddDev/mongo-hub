import { useState } from 'react'
import { formatMoney, type TransactionType } from '@shared/money'
import { axisTicks, type MonthSummary } from '@shared/year-summary'
import { monthName } from './month-name'

const SERIES: { type: TransactionType; label: string }[] = [
  { type: 'income', label: 'Ingresos' },
  { type: 'expense', label: 'Gastos' }
]

const axisMoney = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  useGrouping: 'always'
})

const shortMonth = (month: string): string => monthName(month).slice(0, 3)

/** Ingresos y gastos de cada mes, uno al lado del otro. Lo previsto va rayado, encima. */
export function YearChart({ months }: { months: MonthSummary[] }) {
  const [active, setActive] = useState<number | null>(null)
  const ticks = axisTicks(Math.max(...months.flatMap(({ income, expense }) => [income, expense])))
  const top = ticks.at(-1)! || 1
  const height = (amount: number) => `${(amount / top) * 100}%`
  const shown = active === null ? undefined : months[active]

  return (
    <figure className="year-chart">
      <figcaption>
        {SERIES.map(({ type, label }) => (
          <span key={type}>
            <i className={type} aria-hidden /> {label}
          </span>
        ))}
        {months.some(({ planned }) => planned.income > 0 || planned.expense > 0) && (
          <span>
            <i className="planned" aria-hidden /> Previsto
          </span>
        )}
      </figcaption>
      <div className="plot">
        {ticks.map((tick) => (
          <div key={tick} className="gridline" style={{ bottom: height(tick) }} aria-hidden>
            <span>{axisMoney.format(tick)}</span>
          </div>
        ))}
        <ul onPointerLeave={() => setActive(null)}>
          {months.map((item, index) => (
            <li
              key={item.month}
              tabIndex={0}
              aria-label={`${monthName(item.month)}: ingresos ${formatMoney(item.income)}, gastos ${formatMoney(item.expense)}, balance ${formatMoney(item.balance)}`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            >
              {SERIES.map(({ type }) => (
                <div key={type} className={`bar ${type}`} style={{ height: height(item[type]) }}>
                  {item.planned[type] > 0 && (
                    <div className="planned" style={{ flexGrow: item.planned[type] }} />
                  )}
                  {item[type] > item.planned[type] && (
                    <div style={{ flexGrow: item[type] - item.planned[type] }} />
                  )}
                </div>
              ))}
              <span aria-hidden>{shortMonth(item.month)}</span>
            </li>
          ))}
        </ul>
        {shown && (
          <div
            className={active! < 6 ? 'chart-tip' : 'chart-tip left'}
            style={{ '--month': active } as React.CSSProperties}
            aria-hidden
          >
            <strong>{monthName(shown.month)}</strong>
            {SERIES.map(({ type, label }) => (
              <p key={type}>
                <i className={type} />
                <b>{formatMoney(shown[type])}</b> {label.toLowerCase()}
                {shown.planned[type] > 0 && ` (${formatMoney(shown.planned[type])} previstos)`}
              </p>
            ))}
            <p>
              <i />
              <b>{formatMoney(shown.balance)}</b> balance
            </p>
          </div>
        )}
      </div>
    </figure>
  )
}
