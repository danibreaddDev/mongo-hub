import { randomInt } from 'node:crypto'
import {
  CHECK_INS,
  checkInCells,
  checkInKinds,
  FOOD_TAB,
  hasTrainingData,
  HealthError,
  normalize,
  trainingNumber,
  type CellWrite,
  type CheckInKind,
  type CheckInWeek,
  type EditableCell,
  type Food,
  type Grid,
  type Training,
  type TrainingDay,
  type TrainingWeek
} from '@shared/health'
import {
  loadRanges,
  parseCheckIns,
  parseFood,
  parseTraining,
  withRealLoads
} from '@shared/health-sheet'
import type { SheetTab, Spreadsheet } from './google-sheets'

/** Pestañas que se leen de una vez al buscar la semana en curso. */
const TABS_PER_READ = 8
/** Semanas con las que se hace el resumen: unos dos meses. */
const RECENT_WEEKS = 9

const trainingTabs = (tabs: SheetTab[]): SheetTab[] =>
  tabs
    .filter((tab) => trainingNumber(tab.title) !== null)
    .sort((a, b) => trainingNumber(a.title)! - trainingNumber(b.title)!)

const trainingCells = (days: TrainingDay[]): EditableCell[] =>
  days.flatMap((day) =>
    day.exercises.flatMap((exercise) => [
      ...exercise.sets.flatMap((set) => [set.load, set.reps]),
      exercise.notes
    ])
  )

/** Lee y escribe la hoja del entrenador. Solo toca las celdas que rellena el usuario. */
export function createHealthSheetStore(sheet: Spreadsheet) {
  /** Nombre real de una pestaña: puede cambiar en mayúsculas, tildes o espacios. */
  const titleOf = (tabs: SheetTab[], name: string): string => {
    const tab = tabs.find(({ title }) => normalize(title) === normalize(name))
    if (!tab) throw new HealthError(`La hoja no tiene la pestaña «${name}».`)
    return tab.title
  }

  const readCheckIns = async (): Promise<{
    weeks: CheckInWeek[]
    titles: Record<CheckInKind, string>
  }> => {
    const tabs = await sheet.tabs()
    const names = checkInKinds.map((kind) => titleOf(tabs, CHECK_INS[kind].tab))
    const grids = await sheet.read(names)
    const byKind = <Value>(values: Value[]) =>
      Object.fromEntries(checkInKinds.map((kind, index) => [kind, values[index]!])) as Record<
        CheckInKind,
        Value
      >
    return { weeks: parseCheckIns(byKind<Grid>(grids)), titles: byKind(names) }
  }

  /** Quita el formato de fecha: si no, la hoja enseñaría 12,5 kg como «11.1». */
  const showAsNumbers = async (title: string, cells: string[]) => {
    if (cells.length === 0) return
    const dates = await sheet.dateCells(title, cells)
    if (dates.length === 0) return
    const sheetId = (await sheet.tabs()).find((tab) => tab.title === title)?.id
    await sheet.change(
      dates.map(({ row, column }) => ({
        updateCells: {
          range: {
            sheetId,
            startRowIndex: row,
            endRowIndex: row + 1,
            startColumnIndex: column,
            endColumnIndex: column + 1
          },
          fields: 'userEnteredFormat.numberFormat'
        }
      }))
    )
  }

  const readTrainingGrids = async (titles: string[]): Promise<Grid[]> => {
    const [grids, numbers] = await Promise.all([sheet.read(titles), sheet.read(titles, 'number')])
    return grids.map((grid, index) => withRealLoads(grid, numbers[index] ?? []))
  }

  /**
   * Escribe solo si cada celda sigue siendo la misma y con lo que tenía al leerla: el entrenador
   * puede estar cambiando la hoja a la vez.
   */
  const save = async (title: string, current: EditableCell[], writes: CellWrite[]) => {
    const changes = writes.filter((write) => write.next !== write.value)
    if (changes.length === 0) return
    const known = new Map(current.map((cell) => [cell.cell, cell]))
    for (const write of changes) {
      const cell = known.get(write.cell)
      if (!cell || cell.key !== write.key || cell.value !== write.value) {
        throw new HealthError(
          'La hoja ha cambiado mientras escribías y no se ha guardado nada. Vuelve a leerla e inténtalo otra vez.',
          'conflict'
        )
      }
    }
    await showAsNumbers(
      title,
      changes.filter(({ next }) => typeof next === 'number').map(({ cell }) => cell)
    )
    await sheet.write(
      title,
      changes.map(({ cell, next }) => ({ cell, value: next }))
    )
  }

  const readTraining = async (title: string): Promise<{ grid: Grid; days: TrainingDay[] }> => {
    // Si no, se podría pedir escribir en cualquier otra pestaña.
    if (trainingNumber(title) === null) throw new HealthError('Esa pestaña no es de entreno.')
    const [grid = []] = await readTrainingGrids([title])
    return { grid, days: parseTraining(grid) }
  }

  const training = async (wanted?: string): Promise<Training> => {
    const all = trainingTabs(await sheet.tabs())
    const tabs = all.map((tab) => tab.title)
    if (wanted !== undefined) {
      if (!tabs.includes(wanted)) throw new HealthError(`Ya no existe la pestaña «${wanted}».`)
      return { tabs, tab: wanted, days: (await readTraining(wanted)).days }
    }

    const visible = all.filter((tab) => !tab.hidden)
    const candidates = visible.length > 0 ? visible : all
    if (candidates.length === 0) throw new HealthError('La hoja no tiene pestañas de entreno.')
    // De atrás adelante: el entrenador puede dejar preparadas muchas semanas vacías.
    let first: Training | undefined
    for (let end = candidates.length; end > 0; end -= TABS_PER_READ) {
      const group = candidates.slice(Math.max(end - TABS_PER_READ, 0), end)
      const grids = await readTrainingGrids(group.map((tab) => tab.title))
      const weeks = group.map((tab, index) => ({
        tabs,
        tab: tab.title,
        days: parseTraining(grids[index] ?? [])
      }))
      const current = weeks.findLast(({ days }) => hasTrainingData(days))
      if (current) return current
      first = weeks[0]
    }
    return first!
  }

  return {
    checkIns: async (): Promise<CheckInWeek[]> => (await readCheckIns()).weeks,

    async food(): Promise<Food> {
      const [grid = []] = await sheet.read([titleOf(await sheet.tabs(), FOOD_TAB)])
      return parseFood(grid)
    },

    training,

    async recentTraining(): Promise<TrainingWeek[]> {
      const { tabs, tab } = await training()
      const current = tabs.indexOf(tab)
      const recent = tabs.slice(Math.max(current + 1 - RECENT_WEEKS, 0), current + 2)
      const grids = await readTrainingGrids(recent)
      return recent.map((title, index) => ({
        tab: title,
        days: parseTraining(grids[index] ?? [])
      }))
    },

    async saveCheckIn(kind: CheckInKind, writes: CellWrite[]): Promise<void> {
      const { weeks, titles } = await readCheckIns()
      const cells = weeks.flatMap((week) => checkInCells(week, kind))
      await save(titles[kind], cells, writes)
    },

    async saveTraining(tab: string, writes: CellWrite[]): Promise<void> {
      await save(tab, trainingCells((await readTraining(tab)).days), writes)
    },

    async addTrainingWeek(): Promise<string> {
      const last = trainingTabs(await sheet.tabs()).at(-1)
      if (!last) throw new HealthError('La hoja no tiene pestañas de entreno.')
      const { grid, days } = await readTraining(last.title)
      if (!hasTrainingData(days)) {
        throw new HealthError(`La pestaña «${last.title}» aún está vacía: úsala antes de copiarla.`)
      }

      const title = String(trainingNumber(last.title)! + 1)
      const sheetId = randomInt(1, 2 ** 31 - 1)
      await sheet.change([
        {
          duplicateSheet: {
            sourceSheetId: last.id,
            insertSheetIndex: last.index + 1,
            newSheetId: sheetId,
            newSheetName: title
          }
        },
        {
          updateSheetProperties: { properties: { sheetId, hidden: false }, fields: 'hidden' }
        },
        ...loadRanges(grid).map((range) => ({
          updateCells: { range: { sheetId, ...range }, fields: 'userEnteredValue' }
        })),
        // «Anterior» y «Progreso» comparan con otra pestaña: ahora es la que se ha copiado.
        {
          findReplace: {
            find: "'\\s*\\d+(\\s[^']*)?'!",
            replacement: `'${last.title}'!`,
            searchByRegex: true,
            includeFormulas: true,
            sheetId
          }
        }
      ])
      return title
    }
  }
}
