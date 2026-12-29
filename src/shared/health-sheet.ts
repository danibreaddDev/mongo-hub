import {
  isBlank,
  measureFields,
  normalize,
  reviewFields,
  type CellValue,
  type CheckInKind,
  type CheckInWeek,
  type EditableCell,
  type Exercise,
  type Food,
  type Grid,
  type Macros,
  type Meal,
  type MealPlan,
  type Supplement,
  type TrainingDay
} from './health'

/*
 * Convierte las pestañas de la hoja en datos. Todo se busca por su cabecera y no por su posición:
 * el entrenador añade filas y ejercicios de una semana a otra.
 */

export function columnName(index: number): string {
  let name = ''
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    name = String.fromCharCode(65 + ((rest - 1) % 26)) + name
  }
  return name
}

const text = (value: CellValue | undefined): string => String(value ?? '').trim()

const valueAt = (grid: Grid, row: number, column: number): CellValue => {
  const value = grid[row]?.[column]
  return isBlank(value) ? null : value!
}

const cellAt = (grid: Grid, row: number, column: number, key: string): EditableCell => ({
  cell: `${columnName(column)}${row + 1}`,
  key,
  value: valueAt(grid, row, column)
})

/** «28/12/2026» → «2026-12-28». */
function parseDate(value: CellValue | undefined): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text(value))
  return match && `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}`
}

/** Columna de una cabecera: la que coincide entera o, si no, la que empieza igual. */
function findColumn(headers: string[], header: string): number {
  const wanted = normalize(header)
  const exact = headers.indexOf(wanted)
  return exact >= 0 ? exact : headers.findIndex((name) => name.startsWith(wanted))
}

interface WeekRow {
  row: number
  week: number
  date: string | null
  headers: string[]
}

/** Recorre las filas de semanas. La cabecera se repite cada pocas semanas. */
function weekRows(grid: Grid): WeekRow[] {
  const found: WeekRow[] = []
  let headers: string[] = []
  for (const [row, cells] of grid.entries()) {
    const names = cells.map(normalize)
    if (names.includes('WEEK')) {
      headers = names
      continue
    }
    const week = cells[headers.indexOf('WEEK')]
    if (isBlank(week) || !Number.isInteger(Number(week))) continue
    found.push({
      row,
      week: Number(week),
      date: parseDate(cells[headers.indexOf('FECHA')]),
      headers
    })
  }
  return found
}

/** Celdas de una semana, o undefined si a la pestaña le falta alguna columna. */
function weekCells<Name extends string>(
  grid: Grid,
  { row, week, headers }: WeekRow,
  fields: [Name, { header: string }][]
): Record<Name, EditableCell> | undefined {
  const cells = {} as Record<Name, EditableCell>
  for (const [name, { header }] of fields) {
    const column = findColumn(headers, header)
    if (column < 0) return undefined
    cells[name] = cellAt(grid, row, column, `${week}:${name}`)
  }
  return cells
}

/**
 * Junta las tres pestañas por número de semana. La fecha es la de MAPA: en las otras no siempre
 * coincide.
 */
export function parseCheckIns(grids: Record<CheckInKind, Grid>): CheckInWeek[] {
  const rowsOf = (kind: CheckInKind) => new Map(weekRows(grids[kind]).map((row) => [row.week, row]))
  const measures = rowsOf('measures')
  const reviews = rowsOf('review')

  return weekRows(grids.weight).flatMap((row): CheckInWeek[] => {
    if (!row.date) return []
    const measure = measures.get(row.week)
    const review = reviews.get(row.week)
    return [
      {
        week: row.week,
        date: row.date,
        weight: weekCells(grids.weight, row, [['weight', { header: 'PESO' }]])?.weight,
        measures: measure && weekCells(grids.measures, measure, measureFields),
        review: review && weekCells(grids.review, review, reviewFields)
      }
    ]
  })
}

interface TrainingBlock {
  headerRow: number
  /** Primera fila que ya no es un ejercicio. */
  endRow: number
  headers: string[]
  nameColumn: number
  setColumns: { load: number; reps: number }[]
}

function trainingBlocks(grid: Grid): TrainingBlock[] {
  return grid.flatMap((cells, headerRow): TrainingBlock[] => {
    const headers = cells.map(normalize)
    const nameColumn = headers.indexOf('EJERCICIO')
    const setColumns = headers.flatMap((name, load) => {
      if (name !== 'C') return []
      // Alguna semana hay una columna sin título entre los kilos y las repeticiones.
      const reps = headers.findIndex((other, index) => index > load && other !== '')
      return headers[reps] === 'R' ? [{ load, reps }] : []
    })
    if (nameColumn < 1 || setColumns.length === 0) return []
    // Puede quedar una fila en blanco entre dos ejercicios: se llega hasta el día siguiente.
    const next = grid.findIndex(
      (row, index) => index > headerRow && normalize(row[nameColumn]) === 'EJERCICIO'
    )
    const limit = next < 0 ? grid.length : next - 1
    const isExercise = (row: number) =>
      !isBlank(grid[row]?.[nameColumn]) && !isBlank(grid[row]?.[headers.indexOf('SERIES')])
    let endRow = headerRow + 1
    while (endRow < limit && !isBlank(grid[endRow]?.[nameColumn])) endRow++
    for (let row = endRow; row < limit; row++) if (isExercise(row)) endRow = row + 1
    return [{ headerRow, endRow, headers, nameColumn, setColumns }]
  })
}

/** Bloques de celdas con kilos y repeticiones, para vaciarlos al copiar la semana. */
export const loadRanges = (grid: Grid) =>
  trainingBlocks(grid)
    .filter(({ headerRow, endRow }) => endRow > headerRow + 1)
    .flatMap(({ headerRow, endRow, setColumns }) =>
      setColumns
        .flatMap(({ load, reps }) =>
          // Si hay otra columna en medio, esa no se toca.
          reps === load + 1 ? [[load, reps]] : [load, reps].map((column) => [column, column])
        )
        .map(([first, last]) => ({
          startRowIndex: headerRow + 1,
          endRowIndex: endRow,
          startColumnIndex: first!,
          endColumnIndex: last! + 1
        }))
    )

/** Lo máximo que se puede apuntar en una serie. Una fecha de verdad es un número mucho mayor. */
const MAX_LOAD = 1000

/**
 * Algunas casillas de kilos tienen formato de fecha y enseñan 12,5 como «11.1». `numbers` es la
 * misma pestaña con las fechas como número, de donde se saca el valor real.
 */
export function withRealLoads(grid: Grid, numbers: Grid): Grid {
  const result = grid.map((row) => [...row])
  for (const range of loadRanges(grid)) {
    for (let row = range.startRowIndex; row < range.endRowIndex; row++) {
      for (let column = range.startColumnIndex; column < range.endColumnIndex; column++) {
        const value = numbers[row]?.[column]
        if (typeof result[row]?.[column] !== 'string' || typeof value !== 'number') continue
        if (value <= MAX_LOAD) result[row]![column] = value
      }
    }
  }
  return result
}

/** «70x6, 12,5x8, x» → «70 × 6», «12,5 × 8». */
const parsePrevious = (value: CellValue | undefined): string[] =>
  text(value)
    .split(/,\s+/)
    .filter((set) => /\d/.test(set))
    .map((set) => set.replace('x', ' × ').trim())

export function parseTraining(grid: Grid): TrainingDay[] {
  return trainingBlocks(grid).map(({ headerRow, endRow, headers, nameColumn, setColumns }) => {
    const title = grid[headerRow - 1] ?? []
    const day = normalize(title[nameColumn - 1])
    // Hay dos columnas NOTAS: las indicaciones del entrenador y, tras las series, las tuyas.
    const notesColumn = headers.lastIndexOf('NOTAS')

    const exercises: Exercise[] = []
    for (let row = headerRow + 1; row < endRow; row++) {
      const read = (header: string) => text(grid[row]?.[headers.indexOf(header)])
      const name = read('EJERCICIO')
      if (!name) continue
      const key = `${day}:${name}`
      const planned = Number(read('SERIES')) || setColumns.length
      exercises.push({
        name,
        technique: read('TECNICA'),
        instructions: read('NOTAS'),
        rest: read('DESC'),
        targetSets: read('SERIES'),
        targetReps: read('REPS'),
        intensity: read('INTENSIDAD'),
        coachNotes: read('NOTAS COACH'),
        previous: parsePrevious(grid[row]?.[headers.indexOf('ANTERIOR')]),
        sets: setColumns
          .map((column, index) => ({
            load: cellAt(grid, row, column.load, `${key}:C${index + 1}`),
            reps: cellAt(grid, row, column.reps, `${key}:R${index + 1}`)
          }))
          // Las que pide el entrenador, y las de más si ya tienen algo.
          .filter(
            (set, index) => index < planned || !isBlank(set.load.value) || !isBlank(set.reps.value)
          ),
        notes: cellAt(grid, row, notesColumn, `${key}:notas`)
      })
    }
    return { day, focus: text(title[nameColumn]), exercises }
  })
}

function parseMealPlan(grid: Grid, headerRow: number, headers: string[]): MealPlan {
  const timeColumn = headers.indexOf('HORARIO')
  const baseColumn = headers.indexOf('COMIDA BASE')
  const macros = (row: number): Macros => ({
    calories: valueAt(grid, row, headers.indexOf('CALORIAS')),
    carbs: valueAt(grid, row, headers.indexOf('HIDRATOS')),
    fat: valueAt(grid, row, headers.indexOf('FAT')),
    protein: valueAt(grid, row, headers.indexOf('PRO'))
  })

  const meals: Meal[] = []
  let row = headerRow + 1
  for (; !isBlank(grid[row]?.[timeColumn - 1]); row++) {
    const line = grid[row]!
    meals.push({
      name: text(line[timeColumn - 1]),
      time: text(line[timeColumn]),
      ...macros(row),
      base: text(line[baseColumn]),
      // La hoja pone «ALTENATIVAS»: se admite con y sin la errata.
      alternatives: headers.flatMap((header, column) => {
        const label = /^ALTE\w* (.+)$/.exec(header)?.[1]
        const value = text(line[column])
        return label && value ? [{ label, text: value }] : []
      })
    })
  }

  // El objetivo va unas filas más abajo, antes de la siguiente tabla.
  const targetRow = grid.findIndex(
    (line, index) => index >= row && index < row + 6 && line.map(normalize).includes('OBJETIVO')
  )
  return {
    title: text(grid[headerRow - 1]?.[headers.indexOf('CALORIAS')]),
    meals,
    target: targetRow < 0 ? null : macros(targetRow),
    advice: [baseColumn, baseColumn + 1].flatMap((column) => {
      const label = text(grid[targetRow]?.[column])
      const value = text(grid[targetRow + 1]?.[column])
      return targetRow >= 0 && label && value ? [{ label, text: value }] : []
    })
  }
}

function parseSupplements(grid: Grid, headerRow: number, headers: string[]): Supplement[] {
  const nameColumn = headers.indexOf('SUPLEMENTO')
  const columnWith = (word: string) => headers.findIndex((header) => header.includes(word))
  const found: Supplement[] = []
  for (const line of grid.slice(headerRow + 1)) {
    const name = text(line[nameColumn])
    // Empieza otra tabla.
    if (normalize(name).startsWith('SUPLEMENT')) break
    if (!name) continue
    found.push({
      name,
      about: text(line[columnWith('QUE ES')]),
      benefits: text(line[columnWith('BENEFICIOS')]),
      when: text(line[columnWith('CUANDO')])
    })
  }
  return found
}

export function parseFood(grid: Grid): Food {
  const food: Food = { plans: [], supplements: [] }
  for (const [row, cells] of grid.entries()) {
    const headers = cells.map(normalize)
    if (headers.includes('HORARIO') && headers.includes('COMIDA BASE')) {
      food.plans.push(parseMealPlan(grid, row, headers))
    }
    if (headers.includes('SUPLEMENTO')) {
      food.supplements.push(...parseSupplements(grid, row, headers))
    }
  }
  return food
}
