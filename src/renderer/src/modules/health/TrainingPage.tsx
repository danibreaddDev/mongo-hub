import { ChevronLeft, ChevronRight, CopyPlus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  hasTrainingData,
  isStarted,
  trainingNumber,
  weekdayName,
  type CellWrite,
  type Training,
  type TrainingDay
} from '@shared/health'
import { localDate } from '@shared/event-dates'
import { DayForm } from './DayForm'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'
import { hasDrafts } from './training-drafts'

export function TrainingPage() {
  const { checkIns, onError } = useHealth()
  const [training, setTraining] = useState<Training>()
  const [selectedDay, setSelectedDay] = useState<string>()
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const tab = useRef<string>(undefined)

  const load = useCallback(
    async (wanted?: string) => {
      setBusy(true)
      try {
        const next = await healthRepository.training(wanted)
        tab.current = next.tab
        setTraining(next)
        setFailure('')
      } catch (error) {
        setFailure(onError(error))
      }
      setBusy(false)
    },
    [onError]
  )

  // checkIns cambia cada vez que se vuelve a leer la hoja.
  useEffect(() => void load(tab.current), [checkIns, load])

  if (!training) {
    return failure ? (
      <div className="empty" role="alert">
        <h1>No se han podido leer los entrenos</h1>
        <p>{failure}</p>
        <button className="primary" onClick={() => void load()}>
          Reintentar
        </button>
      </div>
    ) : (
      <p className="hint">Leyendo tus entrenos…</p>
    )
  }

  const position = training.tabs.indexOf(training.tab)
  const previous = training.tabs[position - 1]
  const next = training.tabs[position + 1]

  const save = async (writes: CellWrite[]) => {
    try {
      await healthRepository.saveTraining(training.tab, writes)
    } catch (error) {
      onError(error)
      throw error
    }
  }

  const addWeek = async () => {
    if (hasDrafts(training.tab)) {
      setFailure('Guarda antes las series que has escrito.')
      return
    }
    const question = `Se creará en la hoja la pestaña «${trainingNumber(training.tab)! + 1}», igual que la «${training.tab}» pero sin kilos ni repeticiones. ¿Continuar?`
    if (!window.confirm(question)) return
    setBusy(true)
    try {
      await load(await healthRepository.addTrainingWeek())
    } catch (error) {
      setFailure(onError(error))
      setBusy(false)
    }
  }

  const day =
    training.days.find((item) => item.day === selectedDay) ??
    training.days.find((item) => item.day === weekdayName(localDate())) ??
    training.days[0]

  return (
    <>
      <header className="page-header">
        <h1>Entrenos</h1>
        {!next && hasTrainingData(training.days) && (
          <button className="primary" disabled={busy} onClick={() => void addWeek()}>
            <CopyPlus size={18} aria-hidden /> Crear la semana siguiente
          </button>
        )}
      </header>

      <div className="month">
        <button
          className="secondary"
          aria-label="Semana anterior"
          disabled={busy || !previous}
          onClick={() => void load(previous)}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2>Pestaña {training.tab}</h2>
        <button
          className="secondary"
          aria-label="Semana siguiente"
          disabled={busy || !next}
          onClick={() => void load(next)}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      {failure && (
        <p className="field-error training-failure" role="alert">
          {failure}
        </p>
      )}
      {!day && <p className="hint">No se ha encontrado ningún ejercicio en esta pestaña.</p>}

      <div className="day-tabs">
        {training.days.map((item) => (
          <button
            key={item.day}
            className="secondary"
            aria-pressed={item === day}
            onClick={() => setSelectedDay(item.day)}
          >
            {dayLabel(item)}
          </button>
        ))}
      </div>

      {day && (
        <DayForm
          // Con otros datos, el formulario empieza de cero.
          key={training.tab + JSON.stringify(day)}
          training={training}
          day={day}
          onSave={save}
          onReload={() => load(training.tab)}
        />
      )}
    </>
  )
}

function dayLabel({ day, focus, exercises }: TrainingDay): string {
  const done = exercises.filter(isStarted).length
  const name = day.charAt(0) + day.slice(1).toLowerCase()
  return `${name}${focus && ` · ${focus}`} (${done}/${exercises.length})`
}
