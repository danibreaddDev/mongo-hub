import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { localDate } from '@shared/event-dates'
import { formatDate } from '@shared/fields'
import { weekdayName, type TrainingWeek } from '@shared/health'
import {
  forecastDays,
  readiness,
  trackRecord,
  type ExerciseForecast,
  type Position,
  type Readiness,
  type ReadinessLevel
} from '@shared/health-forecast'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'
import { showSet, StrengthChart } from './StrengthChart'
import { showValue } from './use-check-in'

const LEVELS: Record<ReadinessLevel, { title: string; effect: string }> = {
  good: {
    title: 'Llegas bien a la semana',
    effect: 'La estimación cuenta con que progresas en todos los ejercicios.'
  },
  fair: {
    title: 'Llegas algo cansado',
    effect: 'La estimación cuenta con alguna repetición más, pero sin subir kilos.'
  },
  low: {
    title: 'Llegas con mucho cansancio',
    effect: 'La estimación cuenta con repetir lo de la última vez, sin subir.'
  }
}

const POSITIONS: Record<Position, string> = {
  top: 'habías llegado al tope de repeticiones',
  within: 'estabas dentro del rango',
  below: 'te habías quedado por debajo'
}

const dayName = (day: string): string => day.charAt(0) + day.slice(1).toLowerCase()

export function SummaryPage() {
  const { checkIns, onError } = useHealth()
  const [weeks, setWeeks] = useState<TrainingWeek[]>()
  const [failure, setFailure] = useState('')
  const [selectedDay, setSelectedDay] = useState<string>()

  // checkIns cambia cada vez que se vuelve a leer la hoja.
  useEffect(() => {
    let current = true
    healthRepository
      .recentTraining()
      .then((next) => {
        if (!current) return
        setWeeks(next)
        setFailure('')
      })
      .catch((error: unknown) => {
        if (current) setFailure(onError(error))
      })
    return () => {
      current = false
    }
  }, [checkIns, onError])

  const today = localDate()
  const state = readiness(checkIns.weeks, today)
  const days = weeks ? forecastDays(weeks, state?.level ?? 'good') : []
  const shown =
    days.find(({ day }) => day.day === selectedDay) ??
    days.find(({ day }) => day.day === weekdayName(today)) ??
    days[0]

  return (
    <>
      <header className="page-header">
        <h1>Resumen</h1>
      </header>

      <ReadinessSummary state={state} />

      {failure && (
        <p className="field-error training-failure" role="alert">
          {failure}
        </p>
      )}
      {!weeks && !failure && <p className="hint">Leyendo tus últimas semanas…</p>}

      {shown && (
        <>
          <h2 className="summary-title">Tu próximo entrenamiento</h2>
          <div className="day-tabs">
            {days.map(({ day }) => (
              <button
                key={day.day}
                className="secondary"
                aria-pressed={day === shown.day}
                onClick={() => setSelectedDay(day.day)}
              >
                {dayName(day.day)}
                {day.focus && ` · ${day.focus}`}
              </button>
            ))}
          </div>
          <p className="hint summary-tab">Pestaña {shown.tab}</p>
          <ul className="forecasts" key={shown.day.day}>
            {shown.exercises.map((forecast, index) => (
              <li key={forecast.exercise.notes.cell}>
                <ExerciseSummary forecast={forecast} tab={shown.tab} open={index === 0} />
              </li>
            ))}
          </ul>
          {weeks && <Reliability weeks={weeks} />}
        </>
      )}
    </>
  )
}

function ReadinessSummary({ state }: { state: Readiness | null }) {
  if (!state) {
    return (
      <section className="readiness">
        <h2>No hay una revisión reciente</h2>
        <p>
          La estimación sale solo de tus entrenos.{' '}
          <Link to="/salud/revision">Rellena la revisión del lunes</Link> para tener en cuenta el
          cansancio y el sueño.
        </p>
      </section>
    )
  }
  const { title, effect } = LEVELS[state.level]
  return (
    <section className="readiness">
      <h2>{title}</h2>
      <p>{effect}</p>
      <p className="hint">
        Según tu revisión del lunes {formatDate(state.date)}.{' '}
        {state.reasons.length > 0
          ? `Lo que resta: ${state.reasons.join(' · ')}.`
          : 'Nada de lo que apuntaste resta.'}
      </p>
    </section>
  )
}

function changeText({ change, sets }: ExerciseForecast): string {
  const first = sets.find(({ last, next }) => last && next)
  if (!first) return 'Sin datos'
  if (change === 'load') return `Sube ${showValue(first.next!.load - first.last!.load)} kg`
  return change === 'reps' ? 'Sube 1 repetición' : 'Repite'
}

function ExerciseSummary({
  forecast,
  tab,
  open
}: {
  forecast: ExerciseForecast
  tab: string
  open: boolean
}) {
  const { exercise, sets, history } = forecast
  const first = sets.find(({ next }) => next)?.next
  return (
    <details open={open}>
      <summary>
        <span>
          <strong>{exercise.name}</strong>
          <small>{changeText(forecast)}</small>
        </span>
        {first && <b>{showSet(first)}</b>}
      </summary>
      {history.length === 0 ? (
        <p className="hint">No lo has hecho este día en las últimas semanas.</p>
      ) : (
        <>
          <table className="forecast-table">
            <thead>
              <tr>
                <th scope="col">Serie</th>
                <th scope="col">Pestaña {history.at(-1)!.tab}</th>
                <th scope="col">Estimación</th>
              </tr>
            </thead>
            <tbody>
              {sets.map(({ last, next }, index) => (
                <tr key={index}>
                  <th scope="row">{index + 1}</th>
                  <td>{last ? showSet(last) : '—'}</td>
                  <td>{next ? showSet(next) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {exercise.targetReps && (
            <p className="hint">Repeticiones que pide tu entrenador: {exercise.targetReps}</p>
          )}
          <StrengthChart forecast={forecast} tab={tab} />
        </>
      )}
    </details>
  )
}

/** Lo que ha pasado otras veces, para saber cuánto fiarse de la estimación. */
function Reliability({ weeks }: { weeks: TrainingWeek[] }) {
  const record = trackRecord(weeks)
  const known = (Object.keys(POSITIONS) as Position[]).filter((name) => record[name].total > 0)
  return (
    <section className="reliability">
      <h2>Cuánto fiarte</h2>
      {known.length > 0 && (
        <>
          <p>
            En tus últimas semanas, así habría ido esta misma estimación. Igualaste o superaste lo
            estimado en:
          </p>
          <ul>
            {known.map((name) => (
              <li key={name}>
                <b>
                  {record[name].met} de {record[name].total}
                </b>{' '}
                series cuando {POSITIONS[name]}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hint">
        Tómala como un objetivo, no como una predicción segura: sube repeticiones hasta el tope de
        cada serie y después kilos. La revisión del lunes solo la frena si llegas cansado. Si algo no
        cuadra, manda lo que diga tu entrenador.
      </p>
    </section>
  )
}
