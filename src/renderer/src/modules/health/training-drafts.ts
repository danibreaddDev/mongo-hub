import { blankToNull, optionalNumber } from '@shared/fields'
import type { CellValue, CellWrite, EditableCell, Exercise, TrainingDay } from '@shared/health'
import { inputValue } from './use-check-in'

/**
 * Lo escrito y aún sin guardar, por pestaña y celda. Se conserva al cambiar de día, de semana o de
 * página, y también al cerrar la app: no se debe perder un entrenamiento a medias.
 */
const STORAGE_KEY = 'health-drafts'
const drafts = new Map<string, string>(
  JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as [string, string][]
)
const persist = () => localStorage.setItem(STORAGE_KEY, JSON.stringify([...drafts]))

const draftKey = (tab: string, { cell, key }: EditableCell) => `${tab}!${cell}|${key}`

export const draftOf = (tab: string, cell: EditableCell): string =>
  drafts.get(draftKey(tab, cell)) ?? inputValue(cell.value)

export function setDraft(tab: string, cell: EditableCell, typed: string): void {
  if (typed === inputValue(cell.value)) drafts.delete(draftKey(tab, cell))
  else drafts.set(draftKey(tab, cell), typed)
  persist()
}

export const hasDrafts = (tab: string): boolean =>
  [...drafts.keys()].some((key) => key.startsWith(`${tab}!`))

const load = optionalNumber(0, 1000)
const reps = optionalNumber(0, 200)

const cellsOf = (day: TrainingDay): { cell: EditableCell; schema?: typeof load }[] =>
  day.exercises.flatMap((exercise) => [
    ...exercise.sets.flatMap((set) => [
      { cell: set.load, schema: load },
      { cell: set.reps, schema: reps }
    ]),
    { cell: exercise.notes }
  ])

export const isDirty = (tab: string, day: TrainingDay): boolean =>
  cellsOf(day).some(({ cell }) => drafts.has(draftKey(tab, cell)))

/** Lo escrito en un día, para saber si ha cambiado desde un momento anterior. */
export const draftSnapshot = (tab: string, day: TrainingDay): string =>
  JSON.stringify(cellsOf(day).map(({ cell }) => drafts.get(draftKey(tab, cell)) ?? null))

/** Celdas cambiadas de un día, listas para enviar, y las que no son válidas. */
export function collectWrites(
  tab: string,
  day: TrainingDay
): { writes: CellWrite[]; errors: Record<string, string> } {
  const writes: CellWrite[] = []
  const errors: Record<string, string> = {}
  for (const { cell, schema } of cellsOf(day)) {
    const typed = drafts.get(draftKey(tab, cell))
    if (typed === undefined) continue
    const parsed = schema?.safeParse(typed)
    if (parsed && !parsed.success) errors[cell.cell] = parsed.error.issues[0]!.message
    else writes.push({ ...cell, next: parsed ? parsed.data : (blankToNull(typed) as CellValue) })
  }
  return { writes, errors }
}

export function clearDrafts(tab: string, day: TrainingDay): void {
  for (const { cell } of cellsOf(day)) drafts.delete(draftKey(tab, cell))
  persist()
}

/** Al desconectar la hoja: lo escrito era para ella. */
export function clearAllDrafts(): void {
  drafts.clear()
  persist()
}

/** Todas las series tienen kilos y repeticiones válidos, guardados o por guardar. */
export const isComplete = (tab: string, exercise: Exercise): boolean =>
  exercise.sets.every((set) => {
    const filled = (cell: EditableCell, schema: typeof load) => {
      const parsed = schema.safeParse(draftOf(tab, cell))
      return parsed.success && parsed.data !== null
    }
    return filled(set.load, load) && filled(set.reps, reps)
  })
