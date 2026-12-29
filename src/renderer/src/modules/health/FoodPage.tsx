import { useEffect, useState } from 'react'
import type { CellValue, Food, Macros, MealPlan } from '@shared/health'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'
import { showValue } from './use-check-in'

/** Comida base y suplementos. Solo se leen: los cambia el entrenador en la hoja. */
export function FoodPage() {
  const { checkIns, onError } = useHealth()
  const [food, setFood] = useState<Food>()
  const [failure, setFailure] = useState('')
  const [selected, setSelected] = useState(0)

  // checkIns cambia cada vez que se vuelve a leer la hoja.
  useEffect(() => {
    let stopped = false
    healthRepository.food().then(
      (next) => {
        if (stopped) return
        setFood(next)
        setFailure('')
      },
      (error: unknown) => {
        if (!stopped) setFailure(onError(error))
      }
    )
    return () => {
      stopped = true
    }
  }, [checkIns, onError])

  const plan = food?.plans[selected]
  return (
    <>
      <header className="page-header">
        <h1>Comida</h1>
      </header>
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}
      {!food && !failure && <p className="hint">Leyendo tus comidas…</p>}
      {food && food.plans.length === 0 && (
        <p className="hint">No se ha encontrado ninguna tabla de comidas en la hoja.</p>
      )}
      {food && food.plans.length > 1 && (
        <div className="day-tabs">
          {food.plans.map((item, index) => (
            <button
              key={item.title}
              className="secondary"
              aria-pressed={index === selected}
              onClick={() => setSelected(index)}
            >
              {planName(item)}
            </button>
          ))}
        </div>
      )}
      {plan && <Plan plan={plan} />}
      {food && food.supplements.length > 0 && (
        <section className="supplements">
          <h2>Suplementación</h2>
          <ul className="exercises">
            {food.supplements.map((item) => (
              <li key={item.name}>
                <h3>{item.name}</h3>
                <p>{item.when}</p>
                <details>
                  <summary>Qué es y para qué sirve</summary>
                  <p>{item.about}</p>
                  <p>{item.benefits}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** «REPARTO RECOMENDADO (ENTRENO)» → «Día de entreno». */
function planName({ title }: MealPlan): string {
  const kind = /\((.+)\)/.exec(title)?.[1]
  return kind ? `Día de ${kind.toLowerCase()}` : title
}

const grams = (value: CellValue): string => (value === null ? '—' : `${showValue(value)} g`)

const macrosText = ({ calories, carbs, fat, protein }: Macros): string =>
  `${showValue(calories)} kcal · Hidratos ${grams(carbs)} · Grasas ${grams(fat)} · Proteínas ${grams(protein)}`

function Plan({ plan }: { plan: MealPlan }) {
  return (
    <>
      {plan.target && (
        <p className="plan-target">
          <strong>Objetivo del día:</strong> {macrosText(plan.target)}
        </p>
      )}
      <ul className="exercises">
        {plan.meals.map((meal) => (
          <li key={meal.name}>
            <h3>
              <span className="meal-time">{meal.time}</span> {meal.name}
            </h3>
            <p>{meal.base}</p>
            <p className="hint">{macrosText(meal)}</p>
            {meal.alternatives.length > 0 && (
              <details>
                <summary>Alternativas</summary>
                {meal.alternatives.map((item) => (
                  <p key={item.label}>
                    <strong>{item.label}:</strong> {item.text}
                  </p>
                ))}
              </details>
            )}
          </li>
        ))}
      </ul>
      {plan.advice.map((item) => (
        <p key={item.label} className="hint">
          <strong>{item.label}:</strong> {item.text}
        </p>
      ))}
    </>
  )
}
