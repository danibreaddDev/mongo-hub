import { z } from 'zod'
import { EntityDialog } from '../../components/EntityDialog'
import { SelectField, TextField } from '../../components/Field'
import { formatDate, optionalNumber, optionalText } from '@shared/fields'
import { measureFields, type CellValue, type MeasureName } from '@shared/health'
import { inputValue, showValue, useCheckIn } from './use-check-in'

const schema = z.object(
  Object.fromEntries<z.ZodType<CellValue>>(
    measureFields.map(([name]) => [name, name === 'photo' ? optionalText() : optionalNumber(10, 250)])
  ) as Record<MeasureName, z.ZodType<CellValue>>
)

export function MeasuresPage() {
  const { weeks, editing, edit, close, save } = useCheckIn('measures')
  const [current] = weeks

  return (
    <>
      <header className="page-header">
        <h1>Medidas</h1>
        {current && (
          <button className="primary" onClick={() => edit(current)}>
            Apuntar esta semana
          </button>
        )}
      </header>

      <div className="table-scroll">
        <table className="year-table measures">
          <thead>
            <tr>
              <th scope="col">Lunes</th>
              {measureFields.map(([name, { label }]) => (
                <th scope="col" key={name}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.week}>
                <th scope="row">
                  <button className="link" onClick={() => edit(week)}>
                    {formatDate(week.date)}
                  </button>
                </th>
                {measureFields.map(([name]) => (
                  <td key={name}>{showValue(week.measures![name].value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing?.measures && (
        <EntityDialog
          key={editing.week}
          title={`Medidas del lunes ${formatDate(editing.date)}`}
          schema={schema}
          onSave={(input) =>
            save(measureFields.map(([name]) => [editing.measures![name], input[name]]))
          }
          onClose={close}
        >
          {(errors) =>
            measureFields.map(([name, { label }]) =>
              name === 'photo' ? (
                <SelectField
                  key={name}
                  label="Foto hecha"
                  name={name}
                  options={{ '': 'Sin indicar', SI: 'Sí', NO: 'No' }}
                  value={editing.measures!.photo.value}
                  errors={errors}
                  wide
                />
              ) : (
                <TextField
                  key={name}
                  label={`${label} (cm)`}
                  name={name}
                  inputMode="decimal"
                  value={inputValue(editing.measures![name].value)}
                  errors={errors}
                />
              )
            )
          }
        </EntityDialog>
      )}
    </>
  )
}
