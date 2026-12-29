import { useRef } from 'react'
import { useSearchParams } from 'react-router'
import { localDate } from '@shared/event-dates'
import {
  HealthError,
  type CellValue,
  type CheckInKind,
  type CheckInWeek,
  type EditableCell
} from '@shared/health'
import { useHealth } from './HealthLayout'
import { healthRepository } from './repository'

/** Semanas ya empezadas, de la más reciente a la más antigua, y la que se está rellenando. */
export function useCheckIn(kind: CheckInKind) {
  const { checkIns, reload, onError } = useHealth()
  const [params, setParams] = useSearchParams()
  // La hoja ha cambiado: se vuelve a leer al cerrar, para no mezclarlo con lo que se está escribiendo.
  const outdated = useRef(false)

  const weeks = checkIns.weeks
    .filter((week) => week[kind] && week.date <= localDate())
    .reverse()

  return {
    weeks,
    // La semana va en la dirección para poder abrirla desde el aviso.
    editing: weeks.find((week) => String(week.week) === params.get('semana')),
    edit: (week: CheckInWeek) => setParams({ semana: String(week.week) }),
    close: () => {
      setParams({}, { replace: true })
      if (outdated.current) void reload()
      outdated.current = false
    },
    save: async (changes: [EditableCell, CellValue][]) => {
      try {
        await healthRepository.saveCheckIn(
          kind,
          changes
            // Lo que se ve igual no se toca: podría ser un número escrito como texto.
            .filter(([cell, next]) => inputValue(cell.value).trim() !== inputValue(next))
            .map(([cell, next]) => ({ ...cell, next }))
        )
      } catch (error) {
        onError(error)
        outdated.current = error instanceof HealthError && error.code === 'conflict'
        throw error
      }
      await reload()
    }
  }
}

/** «70.3» → «70,3». */
export const showValue = (value: CellValue | undefined): string =>
  typeof value === 'number'
    ? value.toLocaleString('es-ES', { maximumFractionDigits: 2 })
    : (value ?? '—')

/** Para un campo de texto: con coma decimal y sin separar los miles. */
export const inputValue = (value: CellValue): string =>
  typeof value === 'number' ? String(value).replace('.', ',') : (value ?? '')
