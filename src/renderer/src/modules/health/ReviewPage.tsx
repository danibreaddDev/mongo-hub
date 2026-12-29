import { z } from 'zod'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, SelectField, TextField } from '../../components/Field'
import { formatDate, optionalNumber, optionalText } from '@shared/fields'
import {
  isBlank,
  missingFields,
  reviewFields,
  type CellValue,
  type CheckInWeek,
  type ReviewName
} from '@shared/health'
import { inputValue, showValue, useCheckIn } from './use-check-in'

const schema = z.object(
  Object.fromEntries<z.ZodType<CellValue>>(
    reviewFields.map(([name, { max }]) => [name, max ? optionalNumber(0, max) : optionalText(2000)])
  ) as Record<ReviewName, z.ZodType<CellValue>>
)

/** «MUY BUENO» → «Muy bueno», solo para enseñarlo. */
const softCase = (text: string): string => text.charAt(0) + text.slice(1).toLowerCase()

/** Las opciones de la hoja y, si tenía otra cosa escrita, también. */
function optionsFor(options: string[], value: CellValue): Record<string, string> {
  const current = value === null ? [] : [String(value)]
  return {
    '': 'Sin indicar',
    ...Object.fromEntries([...options, ...current].map((option) => [option, softCase(option)]))
  }
}

export function ReviewPage() {
  const { weeks, editing, edit, close, save } = useCheckIn('review')
  const [current] = weeks

  return (
    <>
      <header className="page-header">
        <h1>Revisión semanal</h1>
        {current && (
          <button className="primary" onClick={() => edit(current)}>
            Rellenar esta semana
          </button>
        )}
      </header>

      <ul className="money-list">
        {weeks.map((week) => (
          <li key={week.week}>
            <button onClick={() => edit(week)}>
              <span>
                <strong>Lunes {formatDate(week.date)}</strong>
                <small>{summary(week)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {editing?.review && (
        <EntityDialog
          key={editing.week}
          title={`Revisión del lunes ${formatDate(editing.date)}`}
          schema={schema}
          onSave={(input) =>
            save(reviewFields.map(([name]) => [editing.review![name], input[name]]))
          }
          onClose={close}
        >
          {(errors) =>
            reviewFields.map(([name, field]) => {
              const { value } = editing.review![name]
              const label = field.optional ? `${field.label} (opcional)` : field.label
              if (field.options) {
                return (
                  <SelectField
                    key={name}
                    {...{ label, name, errors, value }}
                    options={optionsFor(field.options, value)}
                  />
                )
              }
              if (name === 'comment' || name === 'training') {
                return (
                  <NotesField key={name} {...{ label, name, errors }} value={inputValue(value)} wide />
                )
              }
              return (
                <TextField
                  key={name}
                  {...{ label, name, errors }}
                  value={inputValue(value)}
                  inputMode={field.max ? 'decimal' : undefined}
                  placeholder={name === 'sleepHours' ? '6-7' : undefined}
                />
              )
            })
          }
        </EntityDialog>
      )}
    </>
  )
}

function summary(week: CheckInWeek): string {
  const review = week.review!
  const filled = reviewFields.filter(([name]) => !isBlank(review[name].value))
  if (filled.length === 0) return 'Sin rellenar'
  const missing = missingFields(week, 'review')
  return [
    ...(['comment', 'training'] as const)
      .filter((name) => !isBlank(review[name].value))
      .map((name) => String(review[name].value)),
    ...filled
      .filter(([, field]) => field.options || field.max)
      .map(([name, { label }]) => {
        const { value } = review[name]
        return `${label}: ${typeof value === 'string' ? softCase(value).toLowerCase() : showValue(value)}`
      }),
    ...(missing.length > 0 ? [`Falta: ${missing.join(', ').toLowerCase()}`] : [])
  ].join(' · ')
}
