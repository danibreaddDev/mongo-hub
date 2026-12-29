import type { EditableCell, Exercise } from '@shared/health'

/** Un ejercicio con sus indicaciones y las casillas de cada serie. */
export function ExerciseFields({
  exercise,
  errors,
  showInstructions = false,
  estimate,
  initial,
  onChange
}: {
  exercise: Exercise
  errors: Record<string, string>
  showInstructions?: boolean
  /** Lo que se espera hoy en cada serie, como «72,5 × 6». */
  estimate?: { label: string; sets: string[] }
  initial: (cell: EditableCell) => string
  onChange: (cell: EditableCell, typed: string) => void
}) {
  const goal = [
    exercise.targetSets && `${exercise.targetSets} ${exercise.targetSets === '1' ? 'serie' : 'series'}`,
    exercise.targetReps && `${exercise.targetReps} reps`,
    exercise.intensity,
    exercise.technique,
    exercise.rest && `Descanso: ${exercise.rest.toLowerCase()}`
  ].filter(Boolean)
  const invalid = exercise.sets
    .flatMap((set) => [errors[set.load.cell], errors[set.reps.cell]])
    .find((message) => message !== undefined)

  const number = (cell: EditableCell, label: string) => (
    <input
      aria-label={label}
      aria-invalid={cell.cell in errors || undefined}
      inputMode="decimal"
      autoComplete="off"
      defaultValue={initial(cell)}
      onChange={(event) => onChange(cell, event.target.value)}
    />
  )

  return (
    <li>
      <h3>{exercise.name}</h3>
      <p className="hint">{goal.join(' · ')}</p>
      {exercise.previous.length > 0 && (
        <p>
          <strong>Semana anterior:</strong> {exercise.previous.join(' | ')}
        </p>
      )}
      {estimate && (
        <p>
          <strong>{estimate.label}:</strong> {estimate.sets.join(' | ')}
        </p>
      )}
      <div className="sets">
        {exercise.sets.map((set, index) => (
          <fieldset key={set.load.cell}>
            <legend>Serie {index + 1}</legend>
            {number(set.load, `${exercise.name}, serie ${index + 1}, kilos`)}
            <span>kg ×</span>
            {number(set.reps, `${exercise.name}, serie ${index + 1}, repeticiones`)}
          </fieldset>
        ))}
      </div>
      {invalid && (
        <p className="field-error" role="alert">
          {invalid}
        </p>
      )}
      <input
        className="exercise-notes"
        aria-label={`${exercise.name}, notas`}
        placeholder="Notas"
        autoComplete="off"
        defaultValue={initial(exercise.notes)}
        onChange={(event) => onChange(exercise.notes, event.target.value)}
      />
      {(exercise.instructions || exercise.coachNotes) && (
        <details open={showInstructions}>
          <summary>Indicaciones del entrenador</summary>
          <p>{exercise.instructions}</p>
          <p>{exercise.coachNotes}</p>
        </details>
      )}
    </li>
  )
}
