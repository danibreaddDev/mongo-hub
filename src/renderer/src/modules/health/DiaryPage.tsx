import { ArrowLeft, ArrowRight, Check, Copy, Play } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { localDate } from '@shared/event-dates'
import {
  copyableSets,
  isBlank,
  isStarted,
  startsNewWeek,
  weekdayName,
  type Training,
  type TrainingDay,
  type TrainingWeek
} from '@shared/health'
import { forecastExercises, readiness, type ReadinessLevel } from '@shared/health-forecast'
import { CopyPrevious, doneSets } from './CopyPrevious'
import { ExerciseFields } from './ExerciseFields'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'
import { showSet } from './StrengthChart'
import { inputValue } from './use-check-in'
import { clearDrafts, collectWrites, draftOf, isComplete, setDraft } from './training-drafts'
import { readSession, writeSession, type WorkoutSession } from './workout-session'

type Today =
  | { kind: 'rest' }
  /** Hace falta una pestaña nueva para esta semana. */
  | { kind: 'no-tab' }
  /** La pestaña no tiene ningún día con la forma de siempre. */
  | { kind: 'unreadable'; tab: string }
  | { kind: 'workout'; training: Training; day: TrainingDay }

/** La pestaña elegida o, si no, la del entreno en marcha o la semana que toca. */
async function loadToday(wanted?: string): Promise<Today> {
  const latest = await healthRepository.training()
  const session = readSession()
  const open = async (tab: string, dayName: string): Promise<Today | null> => {
    if (!latest.tabs.includes(tab)) return null
    const training = tab === latest.tab ? latest : await healthRepository.training(tab)
    if (training.days.length === 0) return { kind: 'unreadable', tab }
    const day = training.days.find((item) => item.day === dayName)
    return day ? { kind: 'workout', training, day } : null
  }

  if (session) {
    const current = await open(session.tab, session.day)
    if (current) return current
    // La hoja ya no tiene ese entreno.
    writeSession(null)
  }

  const today = weekdayName(localDate())
  if (wanted !== undefined) return (await open(wanted, today)) ?? { kind: 'rest' }
  if (latest.days.length === 0) return { kind: 'unreadable', tab: latest.tab }
  if (!latest.days.some((item) => item.day === today)) return { kind: 'rest' }
  if (!startsNewWeek(latest.days, today)) return (await open(latest.tab, today))!
  const next = latest.tabs[latest.tabs.indexOf(latest.tab) + 1]
  if (next === undefined) return { kind: 'no-tab' }
  return (await open(next, today)) ?? { kind: 'rest' }
}

/** El entrenamiento de hoy, ejercicio a ejercicio. Se guarda en la hoja al terminar. */
export function DiaryPage() {
  const { checkIns, onError } = useHealth()
  const [today, setToday] = useState<Today>()
  const [session, setSession] = useState(readSession)
  const [failure, setFailure] = useState('')
  const chosenTab = useRef<string>(undefined)

  const load = useCallback(async () => {
    try {
      setToday(await loadToday(chosenTab.current))
      setSession(readSession())
      setFailure('')
    } catch (error) {
      setFailure(onError(error))
    }
  }, [onError])

  // checkIns cambia cada vez que se vuelve a leer la hoja.
  useEffect(() => void load(), [checkIns, load])

  const update = (next: WorkoutSession) => {
    writeSession(next)
    setSession(next)
  }

  const finish = async (training: Training, day: TrainingDay, current: WorkoutSession) => {
    const done = { ...day, exercises: day.exercises.slice(0, current.reached + 1) }
    const { writes, errors } = collectWrites(training.tab, done)
    if (Object.keys(errors).length > 0) {
      setFailure('Hay algún número que no es válido. Revisa los ejercicios anteriores.')
      return
    }
    setFailure('')
    try {
      await healthRepository.saveTraining(training.tab, writes)
    } catch (error) {
      setFailure(onError(error))
      return
    }
    clearDrafts(training.tab, day)
    update({ ...current, finished: true, time: Date.now() })
    await load()
  }

  const problem = failure && (
    <p className="field-error training-failure" role="alert">
      {failure}{' '}
      <button type="button" className="link" onClick={() => void load()}>
        Volver a leer la hoja
      </button>
    </p>
  )

  return (
    <>
      <header className="page-header">
        <h1>Diario</h1>
      </header>
      {problem}
      {!today && !failure && <p className="hint">Buscando el entrenamiento de hoy…</p>}
      {today?.kind === 'rest' && (
        <>
          <h2>Hoy toca descanso</h2>
          <p className="hint">Tu hoja no tiene ningún entrenamiento para hoy.</p>
        </>
      )}
      {today?.kind === 'unreadable' && (
        <>
          <h2>No se entiende la pestaña {today.tab}</h2>
          <p className="hint">
            No tiene los ejercicios con las columnas de siempre. No se ha escrito nada en ella: apunta
            este entrenamiento en la hoja.
          </p>
        </>
      )}
      {today?.kind === 'no-tab' && (
        <>
          <h2>Falta la semana nueva</h2>
          <p className="hint">
            La última pestaña ya está usada. <Link to="/salud/entrenos">Crea la siguiente</Link> y
            vuelve aquí.
          </p>
        </>
      )}
      {today?.kind === 'workout' && !session && (
        <Start
          {...today}
          onChooseTab={(tab) => {
            chosenTab.current = tab
            void load()
          }}
          onStart={() => {
            const { training, day } = today
            // Se sigue por donde falta en la hoja. Lo copiado de otra semana aún no se ha hecho.
            const missing = day.exercises.findIndex((item) =>
              item.sets.some((set) => isBlank(set.load.value) || isBlank(set.reps.value))
            )
            const step = Math.max(missing, 0)
            update({
              tab: training.tab,
              day: day.day,
              step,
              reached: step,
              finished: false,
              time: Date.now()
            })
          }}
        />
      )}
      {today?.kind === 'workout' && session && !session.finished && (
        <Workout
          key={today.training.tab + JSON.stringify(today.day)}
          {...today}
          step={Math.min(session.step, today.day.exercises.length - 1)}
          reached={session.reached}
          onStep={(step) =>
            update({ ...session, step, reached: Math.max(session.reached, step) })
          }
          onFinish={() => finish(today.training, today.day, session)}
        />
      )}
      {today?.kind === 'workout' && session?.finished && <Finished {...today} />}
    </>
  )
}

const dayTitle = ({ day, focus }: TrainingDay): string =>
  `${day.charAt(0)}${day.slice(1).toLowerCase()}${focus && ` · ${focus}`}`

function Start({
  training,
  day,
  onChooseTab,
  onStart
}: {
  training: Training
  day: TrainingDay
  onChooseTab: (tab: string) => void
  onStart: () => void
}) {
  const position = training.tabs.indexOf(training.tab)
  const nearby = training.tabs.slice(Math.max(position - 1, 0), position + 2)
  const started = day.exercises.filter(isStarted).length
  // Por ejemplo, si se ha escrito a mano en la hoja.
  const done = started === day.exercises.length

  return (
    <div className="workout">
      <h2>{dayTitle(day)}</h2>
      <div className="workout-tab">
        <label htmlFor="workout-tab">{done ? 'Pestaña' : 'Se guardará en la pestaña'}</label>
        <select
          id="workout-tab"
          value={training.tab}
          onChange={(event) => onChooseTab(event.target.value)}
        >
          {nearby.map((tab) => (
            <option key={tab}>{tab}</option>
          ))}
        </select>
      </div>
      {done && (
        <p>
          Este entrenamiento ya está apuntado en la hoja. Puedes corregirlo en{' '}
          <Link to="/salud/entrenos">Entrenos</Link> o, si aún no has hecho el de hoy, elegir otra
          pestaña.
        </p>
      )}
      {started > 0 && !done && (
        <p className="hint">
          En esa pestaña ya hay {started} de {day.exercises.length} ejercicios con datos.
        </p>
      )}
      <ol className="workout-list">
        {day.exercises.map((exercise) => (
          <li key={exercise.notes.cell}>
            {exercise.name}{' '}
            <span className="hint">
              {isStarted(exercise)
                ? doneSets(exercise)
                : `${exercise.sets.length} ${exercise.sets.length === 1 ? 'serie' : 'series'}`}
            </span>
          </li>
        ))}
      </ol>
      {!done && (
        <>
          <CopyPrevious key={training.tab + JSON.stringify(day)} training={training} day={day} />
          <button className="primary" onClick={onStart}>
            <Play size={18} aria-hidden /> {started > 0 ? 'Seguir' : 'Empezar'} entrenamiento
          </button>
        </>
      )}
    </div>
  )
}

const ESTIMATE_LABELS: Record<ReadinessLevel, string> = {
  good: 'Estimación',
  fair: 'Estimación, sin subir kilos por el cansancio',
  low: 'Estimación, sin subir por el cansancio'
}

function Workout({
  training: { tab, tabs },
  day,
  step,
  reached,
  onStep,
  onFinish
}: {
  training: Training
  day: TrainingDay
  step: number
  reached: number
  onStep: (step: number) => void
  onFinish: () => Promise<void>
}) {
  const { checkIns } = useHealth()
  const [busy, setBusy] = useState(false)
  // Lo escrito vive en los borradores: solo hace falta volver a pintar.
  const [, repaint] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  const [previous, setPrevious] = useState<TrainingDay>()
  const [previousFailed, setPreviousFailed] = useState(false)
  const [weeks, setWeeks] = useState<TrainingWeek[]>([])
  /** Veces que se ha copiado: las casillas se vuelven a crear con los datos nuevos. */
  const [copies, setCopies] = useState(0)

  const previousTab = tabs[tabs.indexOf(tab) - 1]
  useEffect(() => {
    if (previousTab === undefined) return
    healthRepository
      .training(previousTab)
      .then(({ days }) => setPrevious(days.find((item) => item.day === day.day)))
      .catch((error: unknown) => {
        // Se puede seguir entrenando sin ella.
        console.error(error)
        setPreviousFailed(true)
      })
  }, [previousTab, day.day])

  useEffect(() => {
    // Sin estimación se puede entrenar igual.
    healthRepository.recentTraining().then(setWeeks).catch(console.error)
  }, [])

  // Al pasar de ejercicio, directo a la primera casilla.
  useEffect(() => form.current?.querySelector('input')?.focus(), [step])
  // Al copiar, directo al botón de seguir.
  useEffect(() => {
    if (copies > 0) form.current?.querySelector<HTMLElement>('.workout-actions .primary')?.focus()
  }, [copies])

  const exercise = day.exercises[step]!
  const last = step === day.exercises.length - 1
  const complete = isComplete(tab, exercise)
  // Solo las casillas vacías: lo que ya se ha escrito no se cambia.
  const own = new Set(exercise.sets.flatMap((set) => [set.load.cell, set.reps.cell]))
  const repeatable = previous
    ? copyableSets(day, previous).values.filter(
        ([cell]) => own.has(cell.cell) && draftOf(tab, cell).trim() === ''
      )
    : []

  // Solo con las semanas anteriores: lo que ya tenga esta pestaña no es una referencia.
  const earlier = weeks.filter((week) => tabs.indexOf(week.tab) < tabs.indexOf(tab))
  const level = readiness(checkIns.weeks, localDate())?.level ?? 'good'
  const expected = forecastExercises(earlier, day, level)[step]!.sets.map(({ next }) => next)

  const repeat = () => {
    for (const [cell, value] of repeatable) setDraft(tab, cell, inputValue(value))
    setCopies((count) => count + 1)
  }

  const finish = async () => {
    setBusy(true)
    await onFinish()
    setBusy(false)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy || !complete) return
    if (last) void finish()
    else onStep(step + 1)
  }

  const finishEarly = () => {
    const names = day.exercises.slice(0, reached + 1).map((item) => item.name)
    const question = `¿Terminar ya? Se guardará lo que pone en: ${names.join(', ')}. Lo demás se quedará sin hacer.`
    if (window.confirm(question)) void finish()
  }

  return (
    <form ref={form} className="workout" onSubmit={submit} noValidate>
      <div>
        <h2>{dayTitle(day)}</h2>
        <p className="hint">
          Ejercicio {step + 1} de {day.exercises.length} · Pestaña {tab}
        </p>
        <progress
          max={day.exercises.length}
          value={reached}
          aria-label="Ejercicios completados"
        />
      </div>
      <fieldset className="plain" disabled={busy}>
        <ul className="exercises">
          <ExerciseFields
            key={`${step}-${copies}`}
            exercise={exercise}
            errors={collectWrites(tab, day).errors}
            showInstructions
            estimate={
              expected.some(Boolean)
                ? {
                    label: ESTIMATE_LABELS[level],
                    sets: expected.map((set) => (set ? showSet(set) : '—'))
                  }
                : undefined
            }
            initial={(cell) => draftOf(tab, cell)}
            onChange={(cell, typed) => {
              setDraft(tab, cell, typed)
              repaint((count) => count + 1)
            }}
          />
        </ul>
      </fieldset>
      {repeatable.length > 0 && (
        <button type="button" className="secondary" disabled={busy} onClick={repeat}>
          <Copy size={18} aria-hidden /> Igual que la semana anterior
        </button>
      )}
      {previousFailed && (
        <p className="hint">No se ha podido leer la semana anterior para copiarla.</p>
      )}
      {!complete && (
        <p className="hint">
          Apunta los kilos y las repeticiones de todas las series para seguir. Si es sin peso, pon 0.
        </p>
      )}
      <div className="workout-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy || step === 0}
          onClick={() => onStep(step - 1)}
        >
          <ArrowLeft size={18} aria-hidden /> Anterior
        </button>
        <button className="primary" disabled={busy || !complete}>
          {last ? (
            <>
              <Check size={18} aria-hidden /> {busy ? 'Guardando…' : 'Finalizar entrenamiento'}
            </>
          ) : (
            <>
              Siguiente ejercicio <ArrowRight size={18} aria-hidden />
            </>
          )}
        </button>
        {!(last && complete) && (
          <button type="button" className="link" disabled={busy} onClick={finishEarly}>
            Terminar antes
          </button>
        )}
      </div>
    </form>
  )
}

function Finished({ training, day }: { training: Training; day: TrainingDay }) {
  return (
    <div className="workout">
      <div>
        <h2>Entrenamiento terminado</h2>
        <p className="hint">
          Guardado en la hoja: {dayTitle(day)}, pestaña {training.tab}.
        </p>
      </div>
      <ul className="exercises">
        {day.exercises.map((exercise) => (
          <li key={exercise.notes.cell}>
            <h3>{exercise.name}</h3>
            <p>
              {doneSets(exercise)}
            </p>
          </li>
        ))}
      </ul>
      <p className="hint">
        Si te has equivocado en algo, puedes corregirlo en{' '}
        <Link to="/salud/entrenos">Entrenos</Link>.
      </p>
    </div>
  )
}
