import { z } from 'zod'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { formatDate, optionalNumber } from '@shared/fields'
import { inputValue, showValue, useCheckIn } from './use-check-in'

const schema = z.object({ weight: optionalNumber(30, 300) })

export function WeightPage() {
  const { weeks, editing, edit, close, save } = useCheckIn('weight')
  const [current] = weeks

  return (
    <>
      <header className="page-header">
        <h1>Peso</h1>
        {current && (
          <button className="primary" onClick={() => edit(current)}>
            Apuntar esta semana
          </button>
        )}
      </header>

      <ul className="money-list">
        {weeks.map((week, index) => {
          const value = week.weight?.value
          const before = weeks[index + 1]?.weight?.value
          const change =
            typeof value === 'number' && typeof before === 'number' ? value - before : null
          return (
            <li key={week.week}>
              <button onClick={() => edit(week)}>
                <span>
                  <strong>Lunes {formatDate(week.date)}</strong>
                  <small>Semana {week.week}</small>
                </span>
                <span className="price">
                  <b>{typeof value === 'number' ? `${showValue(value)} kg` : showValue(value)}</b>
                  {change !== null && (
                    <small>
                      {change > 0 && '+'}
                      {change.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg
                    </small>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {editing?.weight && (
        <EntityDialog
          key={editing.week}
          title={`Peso del lunes ${formatDate(editing.date)}`}
          schema={schema}
          onSave={({ weight }) => save([[editing.weight!, weight]])}
          onClose={close}
        >
          {(errors) => (
            <TextField
              label="Peso (kg)"
              name="weight"
              inputMode="decimal"
              value={inputValue(editing.weight!.value)}
              errors={errors}
            />
          )}
        </EntityDialog>
      )}
    </>
  )
}
