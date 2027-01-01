import { Link, useNavigate } from 'react-router'
import { bankAccount } from '@shared/bank'
import { monthPlan } from '@shared/budgets'
import { localDate } from '@shared/event-dates'
import { expectedBalance, upcomingThisMonth } from '@shared/forecast'
import { ACCOUNT_LABELS, formatMoney } from '@shared/money'
import { yearSummary } from '@shared/year-summary'
import { BankPanel } from './BankPanel'
import { BudgetBar } from './BudgetBar'
import { useMoney } from './MoneyLayout'
import { monthName } from './month-name'
import { MovementList, movementRows, type MovementRow } from './MovementList'
import { plannedText } from './planned-text'
import { TransferHint } from './TransferHint'
import { useBanks } from './use-banks'
import { YearChart } from './YearChart'

/** Movimientos recientes que se enseñan. */
const RECENT = 5

/** Cómo está la cuenta hoy y qué se espera. */
export function SummaryPage() {
  const data = useMoney()
  const banks = useBanks()
  const navigate = useNavigate()
  const today = localDate()
  const month = today.slice(0, 7)
  const year = Number(today.slice(0, 4))
  const openMonth = ({ date }: { date: string }) =>
    void navigate(`/monetario/movimientos?mes=${date.slice(0, 7)}`)

  const summary = yearSummary(data.transactions, data.subscriptions, year)
  const current = summary.months.find((item) => item.month === month)!
  const upcoming = upcomingThisMonth(data)
  const expected =
    banks.balance === null
      ? null
      : expectedBalance(
          banks.balance,
          upcoming,
          banks.status!.connections.map(({ bank }) => bankAccount(bank))
        )
  const planned = plannedText(current.planned)
  const { uses } = monthPlan(data, data.budgets, month)

  const upcomingRows = upcoming.map(
    (item): MovementRow => ({
      ...item,
      id: `${item.source}:${item.date}`,
      entity: item.account ? ACCOUNT_LABELS[item.account] : undefined,
      notes: [],
      counts: true,
      open: () => (item.account ? void navigate('/monetario/suscripciones') : openMonth(item))
    })
  )
  const recentRows = movementRows(data, { transaction: openMonth, movement: openMonth })
    .filter(({ date }) => date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, RECENT)

  return (
    <>
      <header className="page-header">
        <h1>Resumen</h1>
      </header>

      <BankPanel banks={banks} />

      <section className="summary-section">
        <h2 className="capitalized">{monthName(month)}</h2>
        <dl className="money-totals">
          <div>
            <dt>Ingresos</dt>
            <dd>{formatMoney(current.income)}</dd>
          </div>
          <div>
            <dt>Gastos</dt>
            <dd>{formatMoney(current.expense)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd className={current.balance < 0 ? 'negative' : undefined}>
              {formatMoney(current.balance)}
            </dd>
          </div>
          {expected !== null && (
            <div>
              <dt>Saldo estimado a fin de mes</dt>
              <dd className={expected < 0 ? 'negative' : undefined}>{formatMoney(expected)}</dd>
            </div>
          )}
        </dl>
        {planned && <p className="hint">Incluye lo previsto: {planned}.</p>}
        <TransferHint month={month} />
        {expected !== null && (
          <p className="hint">
            El saldo estimado parte del de hoy y cuenta solo lo previsto en esta cuenta, no los gastos
            del día a día.
          </p>
        )}
      </section>

      <section className="summary-section">
        <h2>
          Límites del mes{' '}
          <Link to="/monetario/limites">{uses.length > 0 ? 'Ver detalle' : 'Poner límites'}</Link>
        </h2>
        {uses.length > 0 && (
          <ul className="budgets compact">
            {uses.map((use) => (
              <li key={use.budget.id}>
                <BudgetBar use={use} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="money-columns summary-section">
        <section>
          <h2>Próximos este mes</h2>
          {upcomingRows.length === 0 ? (
            <p className="hint">No queda nada previsto.</p>
          ) : (
            <MovementList rows={upcomingRows} />
          )}
        </section>
        <section>
          <h2>
            Últimos movimientos <Link to="/monetario/movimientos">Ver todos</Link>
          </h2>
          {recentRows.length === 0 ? (
            <p className="hint">Aún no hay movimientos.</p>
          ) : (
            <MovementList rows={recentRows} />
          )}
        </section>
      </div>

      {(summary.income > 0 || summary.expense > 0) && (
        <section className="summary-section">
          <h2>
            Previsión de {year} <Link to="/monetario/anual">Ver detalle</Link>
          </h2>
          <YearChart months={summary.months} />
        </section>
      )}
    </>
  )
}
