import { beforeEach, describe, expect, it } from 'vitest'
import {
  copyableSets,
  missingFields,
  mondayOf,
  pendingCheckIns,
  startsNewWeek,
  weekdayName,
  type CellWrite
} from '@shared/health'
import {
  columnName,
  loadRanges,
  parseCheckIns,
  parseFood,
  parseTraining,
  withRealLoads
} from '@shared/health-sheet'
import { sheetIdFrom, type Spreadsheet } from '../src/main/google-sheets'
import { createHealthSheetStore } from '../src/main/health-sheet-store'
import {
  fakeTabs,
  foodGrid,
  measuresGrid,
  reviewGrid,
  trainingGrid,
  weightGrid,
  type FakeTab
} from './health-fixture'

const weeks = () =>
  parseCheckIns({ weight: weightGrid, measures: measuresGrid, review: reviewGrid })

describe('lectura de la hoja', () => {
  it('nombra las columnas como la hoja', () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual([
      'A',
      'Z',
      'AA',
      'AZ',
      'BA',
      'ZZ',
      'AAA'
    ])
  })

  it('junta las tres pestañas por semana, con la fecha de MAPA', () => {
    const week = weeks()[3]!
    expect(week).toMatchObject({ week: 4, date: '2026-12-28' })
    expect(week.weight).toEqual({ cell: 'F6', key: '4:weight', value: null })
    expect(week.measures?.calf.cell).toBe('L6')
    expect(week.review?.training.cell).toBe('F9')
    expect(week.review?.sleepQuality.cell).toBe('S9')
  })

  it('distingue las medidas básicas de las opcionales con nombre parecido', () => {
    const { measures } = weeks()[0]!
    expect(measures?.glute).toMatchObject({ cell: 'J3', value: 85 })
    expect(measures?.calf).toMatchObject({ cell: 'L3', value: 33 })
  })

  it('lee los ejercicios de cada día con sus celdas', () => {
    const days = parseTraining(trainingGrid(true))
    expect(days.map(({ day, focus }) => [day, focus])).toEqual([
      ['LUNES', 'PUSH'],
      ['MARTES', 'PULL']
    ])
    const [press] = days[0]!.exercises
    expect(press).toMatchObject({
      name: 'PRESS EJEMPLO',
      instructions: 'Indicaciones de PRESS EJEMPLO',
      targetSets: '3',
      previous: ['40 × 7', '37,5 × 8']
    })
    expect(press!.sets).toHaveLength(3)
    expect(press!.sets[1]).toMatchObject({
      load: { cell: 'K5', value: 37.5 },
      reps: { cell: 'L5', value: 9 }
    })
    expect(days[1]!.exercises[0]!.notes).toMatchObject({ cell: 'T10', value: 'Con agarre ancho' })
  })

  it('enseña las series de más si tienen algo apuntado', () => {
    const grid = trainingGrid(true)
    grid[9]![10] = 50
    expect(parseTraining(grid)[1]!.exercises[0]!.sets).toHaveLength(2)
  })

  it('lee las comidas de entreno y descanso, y los suplementos', () => {
    const { plans, supplements } = parseFood(foodGrid)
    expect(plans.map((plan) => plan.target?.calories)).toEqual([2000, 1800])
    expect(plans[0]!.meals).toHaveLength(2)
    expect(plans[0]!.meals[0]).toMatchObject({
      name: 'DESAYUNO',
      time: '09:00h',
      base: '50 g Avena + 1 Plátano',
      alternatives: [
        { label: 'HIDRATOS', text: '60 g Pan' },
        { label: 'PROTEINAS', text: '2 Huevos' }
      ]
    })
    expect(plans[0]!.advice).toEqual([
      { label: 'AGUA', text: '3 L al día' },
      { label: 'SODIO', text: '2 g por comida' }
    ])
    expect(supplements.map((item) => item.name)).toEqual(['CREATINA', 'MAGNESIO'])
  })

  it('saca el identificador de un enlace de Google Sheets', () => {
    const id = 'abcdefghijklmnopqrstuvwxyz_-0123'
    expect(sheetIdFrom(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=1#gid=1`)).toBe(id)
    expect(sheetIdFrom(`https://docs.google.com/spreadsheets/u/1/d/${id}`)).toBe(id)
    expect(sheetIdFrom(`https://ejemplo.com/spreadsheets/d/${id}`)).toBeNull()
  })
})

describe('revisiones pendientes', () => {
  it('sabe en qué lunes empieza una semana', () => {
    expect(mondayOf('2026-12-28')).toBe('2026-12-28')
    expect(mondayOf('2027-01-03')).toBe('2026-12-28')
  })

  it('no exige los campos opcionales', () => {
    expect(missingFields(weeks()[0]!, 'review')).toEqual([])
    expect(missingFields(weeks()[3]!, 'review')).toHaveLength(11)
  })

  it('mantiene lo de otros lunes hasta que se rellena, sin adelantar el siguiente', () => {
    const pending = (since: string, today: string) =>
      pendingCheckIns({ since, weeks: weeks() }, today).map(({ week, kinds }) => [week.week, kinds])

    expect(pending('2026-12-21', '2026-12-27')).toEqual([[3, ['weight']]])
    expect(pending('2026-12-21', '2027-01-03')).toEqual([
      [3, ['weight']],
      [4, ['weight', 'measures', 'review']]
    ])
    // Lo anterior a conectar la hoja no se reclama.
    expect(pending('2026-12-28', '2026-12-28')).toEqual([[4, ['weight', 'measures', 'review']]])
  })
})

describe('pestañas de entreno con otra forma', () => {
  it('lee los kilos que la hoja enseña como fecha', () => {
    const grid = trainingGrid(true)
    const numbers = trainingGrid(true)
    grid[4]![8] = '11.1'
    numbers[4]![8] = 12.5
    // Escrito a mano como 12.5 y convertido en el 12 de mayo: vale lo que se ve.
    grid[4]![10] = '12.5'
    numbers[4]![10] = 46154
    const [set1, set2] = parseTraining(withRealLoads(grid, numbers))[0]!.exercises[0]!.sets
    expect([set1!.load.value, set2!.load.value]).toEqual([12.5, '12.5'])
  })

  it('admite una columna sin título entre los kilos y las repeticiones', () => {
    const grid = trainingGrid(true).map((row) =>
      row.length > 11 ? [...row.slice(0, 11), '', ...row.slice(11)] : row
    )
    const [set1, set2] = parseTraining(grid)[0]!.exercises[0]!.sets
    expect([set1!.reps.cell, set2!.load.cell, set2!.reps.cell]).toEqual(['J5', 'K5', 'M5'])
    expect(set2!.reps.value).toBe(9)
    // La columna de en medio no se vacía.
    const columns = loadRanges(grid).map((range) => [range.startColumnIndex, range.endColumnIndex])
    expect(columns.slice(0, 4)).toEqual([
      [8, 10],
      [10, 11],
      [12, 13],
      [13, 15]
    ])
  })

  it('sigue tras una fila en blanco entre dos ejercicios', () => {
    const grid = trainingGrid(true)
    grid.splice(5, 0, [])
    const [monday, tuesday] = parseTraining(grid)
    expect(monday!.exercises.map(({ name }) => name)).toEqual(['PRESS EJEMPLO', 'FONDOS'])
    expect(tuesday!.exercises).toHaveLength(1)
    expect(loadRanges(grid)[0]).toMatchObject({ startRowIndex: 4, endRowIndex: 7 })
  })
})

describe('entrenamiento de hoy', () => {
  it('nombra los días como la hoja', () => {
    const days = parseTraining(trainingGrid(false)).map(({ day }) => day)
    expect(days).toEqual([weekdayName('2026-12-28'), weekdayName('2026-12-29')])
    expect(weekdayName('2026-12-30')).toBe('MIERCOLES')
  })

  it('sigue en la misma pestaña si solo hay datos de días anteriores', () => {
    const days = parseTraining(trainingGrid(true))
    expect(startsNewWeek(days, 'MARTES')).toBe(false)
  })

  it('copia los kilos y repeticiones de otra semana aunque cambie el orden', () => {
    const source = parseTraining(trainingGrid(true))[0]!
    const day = parseTraining(trainingGrid(false))[0]!
    day.exercises.reverse()
    const { values, missing } = copyableSets(day, source)
    expect(values.map(([{ cell }, value]) => [cell, value])).toEqual([
      ['I6', 10],
      ['J6', 6],
      ['I5', 40],
      ['J5', 8],
      ['K5', 37.5],
      ['L5', 9]
    ])
    expect(missing).toEqual([])
  })

  it('no pisa lo ya apuntado y dice qué ejercicios no estaban', () => {
    const source = parseTraining(trainingGrid(true))[0]!
    const day = parseTraining(trainingGrid(false))[0]!
    day.exercises[0]!.name = 'OTRA MÁQUINA'
    day.exercises[1]!.sets[0]!.load.value = 5
    const { values, missing } = copyableSets(day, source)
    expect(values.map(([{ cell }]) => cell)).toEqual(['J6'])
    expect(missing).toEqual(['OTRA MÁQUINA'])
  })

  it('no pasa a la siguiente si lo último apuntado es el entreno de hoy', () => {
    const days = parseTraining(trainingGrid(true))
    expect(startsNewWeek(days, 'LUNES')).toBe(false)
  })

  it('pasa a la siguiente si ya hay algo de un día posterior', () => {
    const grid = trainingGrid(false)
    grid[9]![8] = 50
    expect(startsNewWeek(parseTraining(grid), 'LUNES')).toBe(true)
  })
})

describe('escritura en la hoja', () => {
  let tabs: FakeTab[]
  let written: [string, { cell: string; value: unknown }[]][]
  let changes: object[]

  const sheet: Spreadsheet = {
    tabs: async () =>
      tabs.map(({ id, title, hidden }, index) => ({ id, title, hidden, index })),
    read: async (titles) => titles.map((title) => tabs.find((tab) => tab.title === title)!.grid),
    dateCells: async () => dates,
    write: async (title, cells) => void written.push([title, cells]),
    change: async (requests) => void changes.push(...requests)
  }
  let dates: { row: number; column: number }[]
  const store = createHealthSheetStore(sheet)
  const gridOf = (title: string) => tabs.find((tab) => tab.title === title)!.grid

  beforeEach(() => {
    tabs = fakeTabs()
    written = []
    changes = []
    dates = []
  })

  const weightWrite = async (next: number): Promise<CellWrite> => ({
    ...(await store.checkIns())[3]!.weight!,
    next
  })

  it('escribe solo lo que cambia, en el nombre real de la pestaña', async () => {
    const { measures } = (await store.checkIns())[3]!
    await store.saveCheckIn('measures', [
      { ...measures!.torso, next: 91.5 },
      { ...measures!.waist, next: null }
    ])
    expect(written).toEqual([['PERÍMETROS REVISIÓN ', [{ cell: 'G6', value: 91.5 }]]])
  })

  it('quita el formato de fecha de las casillas en las que escribe un número', async () => {
    dates = [{ row: 4, column: 8 }]
    const { load } = (await store.training('10')).days[0]!.exercises[0]!.sets[0]!
    await store.saveTraining('10', [{ ...load, next: 12.5 }])
    expect(changes).toEqual([
      {
        updateCells: {
          range: {
            sheetId: 10,
            startRowIndex: 4,
            endRowIndex: 5,
            startColumnIndex: 8,
            endColumnIndex: 9
          },
          fields: 'userEnteredFormat.numberFormat'
        }
      }
    ])
    expect(written).toEqual([['10', [{ cell: 'I5', value: 12.5 }]]])
  })

  it('no pisa un valor que ha cambiado mientras tanto', async () => {
    const write = await weightWrite(61)
    gridOf('MAPA')[5]![5] = 62
    await expect(store.saveCheckIn('weight', [write])).rejects.toMatchObject({ code: 'conflict' })
    expect(written).toEqual([])
  })

  it('no escribe si se han movido las filas', async () => {
    const write = await weightWrite(61)
    gridOf('MAPA').splice(2, 0, ['', 0, '30/11/2026'])
    await expect(store.saveCheckIn('weight', [write])).rejects.toMatchObject({ code: 'conflict' })
    expect(written).toEqual([])
  })

  it('no escribe en celdas que no rellena el usuario', async () => {
    const { days } = await store.training('9')
    const { load } = days[0]!.exercises[0]!.sets[0]!
    await expect(
      store.saveTraining('9', [{ ...load, cell: 'G5', value: 3, next: 5 }])
    ).rejects.toMatchObject({ code: 'conflict' })
    await expect(store.saveTraining('MAPA', [{ ...load, next: 5 }])).rejects.toThrow()
    expect(written).toEqual([])
  })

  it('abre la última semana con algo apuntado', async () => {
    expect(await store.training()).toMatchObject({ tab: '9', tabs: ['8', '9', '10'] })
  })

  it('no copia una semana que sigue vacía', async () => {
    await expect(store.addTrainingWeek()).rejects.toThrow('vacía')
    expect(changes).toEqual([])
  })

  it('da las últimas semanas usadas y solo la siguiente', async () => {
    tabs.push({ ...structuredClone(tabs.at(-1)!), id: 11, title: '11' })
    expect((await store.recentTraining()).map(({ tab }) => tab)).toEqual(['8', '9', '10'])
  })

  it('encuentra la última semana usada aunque haya muchas vacías detrás', async () => {
    for (let week = 11; week <= 30; week++) {
      tabs.push({ id: 100 + week, title: String(week), hidden: false, grid: trainingGrid(false) })
    }
    expect((await store.training()).tab).toBe('9')
  })

  it('reconoce las pestañas con una aclaración o un espacio detrás del número', async () => {
    tabs.at(-1)!.title = '10 '
    tabs.push({ id: 11, title: '11 DESCARGA', hidden: false, grid: trainingGrid(true) })
    tabs.push({ id: 12, title: 'Copia de 9', hidden: false, grid: trainingGrid(true) })
    expect(await store.training()).toMatchObject({
      tab: '11 DESCARGA',
      tabs: ['8', '9', '10 ', '11 DESCARGA']
    })
    expect(await store.addTrainingWeek()).toBe('12')
    const { find, replacement } = (changes.at(-1) as any).findReplace
    expect("='10 '!I7+'11 DESCARGA'!I7+'MAPA'!A1".replace(new RegExp(find, 'g'), replacement)).toBe(
      "='11 DESCARGA'!I7+'11 DESCARGA'!I7+'MAPA'!A1"
    )
  })

  it('copia la última semana, vacía las series y compara con la anterior', async () => {
    tabs.at(-1)!.grid = trainingGrid(true)
    expect(await store.addTrainingWeek()).toBe('11')

    const [duplicate, show, ...rest] = changes as Record<string, any>[]
    const id = duplicate!.duplicateSheet.newSheetId
    expect(duplicate!.duplicateSheet).toMatchObject({
      sourceSheetId: 10,
      insertSheetIndex: 7,
      newSheetName: '11'
    })
    expect(show!.updateSheetProperties.properties).toEqual({ sheetId: id, hidden: false })

    const cleared = rest.filter((request) => request.updateCells)
    // Cinco series en cada uno de los dos días; las notas (columna 19) se conservan.
    expect(cleared).toHaveLength(10)
    expect(cleared[0]!.updateCells).toEqual({
      range: {
        sheetId: id,
        startRowIndex: 4,
        endRowIndex: 6,
        startColumnIndex: 8,
        endColumnIndex: 10
      },
      fields: 'userEnteredValue'
    })
    expect(Math.max(...cleared.map((item) => item.updateCells.range.endColumnIndex))).toBe(18)

    const { find, replacement, sheetId } = rest.at(-1)!.findReplace
    expect(sheetId).toBe(id)
    expect("=IF(I7>'9'!I7,1,'10'!J7)".replace(new RegExp(find, 'g'), replacement)).toBe(
      "=IF(I7>'10'!I7,1,'10'!J7)"
    )
  })
})
