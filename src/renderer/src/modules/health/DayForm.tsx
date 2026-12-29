import { useState, type FormEvent } from 'react'
import {
  HealthError,
  type CellWrite,
  type EditableCell,
  type Training,
  type TrainingDay
} from '@shared/health'
import { CopyPrevious } from './CopyPrevious'
import { ExerciseFields } from './ExerciseFields'
import { errorMessage } from './HealthLayout'
import { clearDrafts, collectWrites, draftOf, isDirty, setDraft } from './training-drafts'

interface Props {
  training: Training
  day: TrainingDay
  onSave: (writes: CellWrite[]) => Promise<void>
  onReload: () => Promise<void>
}

/** Kilos, repeticiones y notas de un día. Solo se envían las celdas que cambian. */
export function DayForm({ training, day, onSave, onReload }: Props) {
  const { tab } = training
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<{ message: string; conflict: boolean }>()
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(() => isDirty(tab, day))
  /** Veces que se ha copiado: las casillas se vuelven a crear con los datos nuevos. */
  const [copies, setCopies] = useState(0)

  const change = (cell: EditableCell, typed: string) => {
    setDraft(tab, cell, typed)
    setDirty(isDirty(tab, day))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const { writes, errors: found } = collectWrites(tab, day)
    setErrors(found)
    setFailure(undefined)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      await onSave(writes)
      clearDrafts(tab, day)
      setDirty(false)
      await onReload()
    } catch (error) {
      setFailure({
        message: errorMessage(error),
        conflict: error instanceof HealthError && error.code === 'conflict'
      })
    }
    setBusy(false)
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      {/* Mientras se guarda no se puede escribir: se perdería al recargar. */}
      <fieldset className="plain" disabled={busy}>
        <CopyPrevious
          training={training}
          day={day}
          onChange={() => {
            setErrors({})
            setDirty(isDirty(tab, day))
            setCopies((count) => count + 1)
          }}
        />
        <ul key={copies} className="exercises">
          {day.exercises.map((exercise) => (
            <ExerciseFields
              key={exercise.notes.cell}
              exercise={exercise}
              errors={errors}
              initial={(cell) => draftOf(tab, cell)}
              onChange={change}
            />
          ))}
        </ul>
      </fieldset>
      {failure && (
        <p className="field-error" role="alert">
          {failure.message}{' '}
          {failure.conflict && (
            <button type="button" className="link" onClick={() => void onReload()}>
              Volver a cargar
            </button>
          )}
        </p>
      )}
      <div className="save-bar">
        <button className="primary" disabled={busy || !dirty}>
          {busy ? 'Guardando…' : 'Guardar en la hoja'}
        </button>
        {dirty && !busy && <span className="hint">Hay cambios sin guardar</span>}
      </div>
    </form>
  )
}
