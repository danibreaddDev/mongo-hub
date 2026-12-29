import { useEffect, useState } from 'react'
import {
  copyableSets,
  isBlank,
  isStarted,
  type Exercise,
  type Training,
  type TrainingDay
} from '@shared/health'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'
import { clearDrafts, draftSnapshot, isDirty, setDraft } from './training-drafts'
import { inputValue, showValue } from './use-check-in'

/** «70 × 6 | 65 × 8», sin las series vacías. */
export const doneSets = (exercise: Exercise): string =>
  isStarted(exercise)
    ? exercise.sets
        .filter((set) => isStarted({ ...exercise, sets: [set] }))
        .map((set) => `${showValue(set.load.value)} × ${showValue(set.reps.value)}`)
        .join(' | ')
    : 'Sin datos'

/** Rellena el entrenamiento con lo hecho ese mismo día de otra semana. No escribe en la hoja. */
export function CopyPrevious({
  training,
  day,
  onChange
}: {
  training: Training
  day: TrainingDay
  /** Lo escrito ha cambiado: hay que volver a pintar las casillas. */
  onChange?: () => void
}) {
  const { onError } = useHealth()
  const earlier = training.tabs.slice(0, training.tabs.indexOf(training.tab)).reverse()
  const [tab, setTab] = useState<string>()
  // undefined: leyendo; null: esa semana no tiene ese día.
  const [source, setSource] = useState<TrainingDay | null>()
  const [failure, setFailure] = useState('')
  const [copied, setCopied] = useState<{ tab: string; missing: string[]; snapshot: string }>()

  useEffect(() => {
    if (tab === undefined) return
    let current = true
    healthRepository
      .training(tab)
      .then(({ days }) => {
        if (current) setSource(days.find((item) => item.day === day.day) ?? null)
      })
      .catch((error: unknown) => {
        if (current) setFailure(onError(error))
      })
    return () => {
      current = false
    }
  }, [tab, day.day, onError])

  const hasGaps = day.exercises.some((exercise) =>
    exercise.sets.some((set) => isBlank(set.load.value) || isBlank(set.reps.value))
  )
  if (earlier.length === 0 || !hasGaps) return null

  const choose = (next: string) => {
    setSource(undefined)
    setFailure('')
    setTab(next)
  }

  if (tab === undefined) {
    return (
      <button
        type="button"
        className="secondary copy-previous-open"
        onClick={() => choose(earlier[0]!)}
      >
        Copiar un entrenamiento anterior
      </button>
    )
  }

  /** Lo copiado se puede quitar sin más; lo escrito a mano, solo si se confirma. */
  const canDiscard = () =>
    !isDirty(training.tab, day) ||
    copied?.snapshot === draftSnapshot(training.tab, day) ||
    window.confirm('Se perderá lo que has escrito sin guardar en este entrenamiento. ¿Continuar?')

  const copy = (from: TrainingDay) => {
    if (!canDiscard()) return
    const { values, missing } = copyableSets(day, from)
    clearDrafts(training.tab, day)
    for (const [cell, value] of values) setDraft(training.tab, cell, inputValue(value))
    setCopied({ tab, missing, snapshot: draftSnapshot(training.tab, day) })
    onChange?.()
  }

  const undo = () => {
    if (!canDiscard()) return
    clearDrafts(training.tab, day)
    setCopied(undefined)
    onChange?.()
  }

  return (
    <section className="copy-previous">
      <div className="workout-tab">
        <label htmlFor="copy-tab">Copiar de la pestaña</label>
        <select id="copy-tab" value={tab} onChange={(event) => choose(event.target.value)}>
          {earlier.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}
      {source === undefined && !failure && <p className="hint">Leyendo esa semana…</p>}
      {source === null && <p className="hint">Esa semana no tiene entrenamiento este día.</p>}
      {source && (
        <>
          <ul className="workout-list">
            {source.exercises.map((exercise) => (
              <li key={exercise.notes.cell}>
                {exercise.name}{' '}
                <span className="hint">
                  {doneSets(exercise)}
                  {exercise.notes.value && ` · ${exercise.notes.value}`}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="secondary"
            disabled={!source.exercises.some(isStarted)}
            onClick={() => copy(source)}
          >
            Copiar kilos y repeticiones
          </button>
        </>
      )}
      {copied && (
        <p role="status">
          Copiado de la pestaña {copied.tab}. Puedes cambiarlo antes de guardar.
          {copied.missing.length > 0 && ` Sin datos que copiar: ${copied.missing.join(', ')}.`}{' '}
          <button type="button" className="link" onClick={undo}>
            Quitar lo copiado
          </button>
        </p>
      )}
    </section>
  )
}
