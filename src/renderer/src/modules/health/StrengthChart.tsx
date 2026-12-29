import { useState } from 'react'
import { strength, type ExerciseForecast, type SetResult } from '@shared/health-forecast'
import { showValue } from './use-check-in'

export const showSet = ({ load, reps }: SetResult): string => `${showValue(load)} × ${reps}`

const showStrength = (value: number): string =>
  `${value.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg`

/** Líneas redondas que abarcan los valores, sin empezar en cero: interesa la diferencia. */
function ticksFor(values: number[]): number[] {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const rough = Math.max((high - low) / 3, 0.5)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((size) => size >= rough)!
  const first = Math.max(Math.floor(low / step - 0.2), 0)
  const last = Math.ceil(high / step + 0.2)
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
}

/** Fuerza estimada en la primera serie de cada semana y, con trazo discontinuo, la próxima. */
export function StrengthChart({ forecast, tab }: { forecast: ExerciseForecast; tab: string }) {
  const [active, setActive] = useState<number | null>(null)
  const next = forecast.sets[0]?.next
  const points = [
    ...forecast.history.flatMap((week) =>
      week.sets[0] ? [{ tab: week.tab, set: week.sets[0], planned: false }] : []
    ),
    ...(next ? [{ tab, set: next, planned: true }] : [])
  ].map((point) => ({ ...point, value: strength(point.set) }))
  // Con el peso del cuerpo no hay kilos que comparar.
  if (points.length < 2 || points.some(({ value }) => value === 0)) return null

  const ticks = ticksFor(points.map(({ value }) => value))
  const bottom = ticks[0]!
  const height = (value: number) => ((value - bottom) / (ticks.at(-1)! - bottom)) * 100
  const left = (index: number) => ((index + 0.5) / points.length) * 100
  const line = (from: number, to: number) =>
    points
      .slice(from, to)
      .map(({ value }, index) => `${left(from + index)},${100 - height(value)}`)
      .join(' ')
  const done = points.filter(({ planned }) => !planned).length
  const shown = active === null ? undefined : points[active]

  return (
    <figure className="strength-chart">
      <figcaption>
        Fuerza estimada en la serie 1: kilos que moverías a una repetición, por pestaña
      </figcaption>
      <div className="plot">
        {ticks.map((tick) => (
          <div key={tick} className="gridline" style={{ bottom: `${height(tick)}%` }} aria-hidden>
            <span>{showStrength(tick)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={line(0, done)} />
          {next && <polyline className="planned" points={line(done - 1, points.length)} />}
        </svg>
        <ul
          style={{ gridTemplateColumns: `repeat(${points.length}, 1fr)` }}
          onPointerLeave={() => setActive(null)}
        >
          {points.map((point, index) => (
            <li
              key={index}
              tabIndex={0}
              aria-label={`${point.planned ? 'Estimación' : `Pestaña ${point.tab}`}: ${showSet(point.set)}, ${showStrength(point.value)}`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            >
              <i
                className={point.planned ? 'planned' : undefined}
                style={{ bottom: `${height(point.value)}%` }}
              />
              <span aria-hidden>{point.planned ? 'Próxima' : point.tab}</span>
            </li>
          ))}
        </ul>
        {shown && (
          <div
            className="chart-tip"
            style={
              active! < points.length / 2
                ? { left: `calc(${left(active!)}% + 14px)` }
                : { left: 'auto', right: `calc(${100 - left(active!)}% + 14px)` }
            }
            aria-hidden
          >
            <strong>{shown.planned ? 'Estimación' : `Pestaña ${shown.tab}`}</strong>
            <p>
              <b>{showSet(shown.set)}</b>
            </p>
            <p>{showStrength(shown.value)} a una repetición</p>
          </div>
        )}
      </div>
    </figure>
  )
}
