/** Lo que hay en una celda; null si está vacía. */
export type CellValue = string | number | null
export type Grid = CellValue[][]

/** Celda que rellena el usuario, con lo que tenía al leerla. */
export interface EditableCell {
  /** Referencia dentro de su pestaña, como «I7». */
  cell: string
  /** Qué es esa celda. Si alguien mueve las filas, deja de coincidir y no se escribe. */
  key: string
  value: CellValue
}

export interface CellWrite extends EditableCell {
  next: CellValue
}

// --- Revisiones de los lunes ---

export type MeasureName =
  | 'photo'
  | 'bicepsRelaxed'
  | 'bicepsFlexed'
  | 'torso'
  | 'waist'
  | 'hip'
  | 'glute'
  | 'thigh'
  | 'calf'

export const measureFields: [MeasureName, { header: string; label: string }][] = [
  ['photo', { header: 'FOTO', label: 'Foto' }],
  ['bicepsRelaxed', { header: 'BÍCEPS R', label: 'Bíceps R' }],
  ['bicepsFlexed', { header: 'BÍCEPS C', label: 'Bíceps C' }],
  ['torso', { header: 'TORSO', label: 'Torso' }],
  ['waist', { header: 'CINTURA', label: 'Cintura' }],
  ['hip', { header: 'CADERA', label: 'Cadera' }],
  ['glute', { header: 'GLÚTEO', label: 'Glúteo' }],
  ['thigh', { header: 'MUSLO', label: 'Muslo' }],
  ['calf', { header: 'GEMELO', label: 'Gemelo' }]
]

export type ReviewName =
  | 'comment'
  | 'training'
  | 'soreness'
  | 'steps'
  | 'cheatMeal'
  | 'performance'
  | 'motivation'
  | 'hunger'
  | 'digestion'
  | 'fatigue'
  | 'stress'
  | 'sleepHours'
  | 'sleepQuality'

export interface ReviewField {
  /** Principio de su cabecera: la hoja añade aclaraciones detrás. */
  header: string
  label: string
  /** Se puede dejar en blanco sin que la revisión quede pendiente. */
  optional?: boolean
  /** Solo en los números. */
  max?: number
  /** Las de los desplegables de la hoja. */
  options?: string[]
}

export const reviewFields: [ReviewName, ReviewField][] = [
  ['comment', { header: 'BREVES COMENTARIOS', label: 'Comentario de la semana', optional: true }],
  ['training', { header: 'FEEDBACK ENTRENO', label: 'Cómo ha ido el entreno' }],
  ['soreness', { header: 'AGUJETAS', label: 'Agujetas (0 a 10)', max: 10 }],
  ['steps', { header: 'MEDIA DE PASOS', label: 'Media de pasos', max: 100_000, optional: true }],
  ['cheatMeal', { header: 'CHEAT MEAL', label: 'Cheat meal', options: ['SÍ', 'NO'] }],
  [
    'performance',
    {
      header: 'RENDIMIENTO',
      label: 'Rendimiento',
      options: ['MUY MALO', 'MALO', 'BUENO', 'MUY BUENO']
    }
  ],
  [
    'motivation',
    { header: 'MOTIVACIÓN', label: 'Motivación', options: ['BAJA', 'NORMAL', 'ALTA'] }
  ],
  [
    'hunger',
    {
      header: 'HAMBRE',
      label: 'Hambre',
      options: ['INSOPORTABLE', 'FUERTE', 'SOPORTABLE', 'AUSENTE']
    }
  ],
  [
    'digestion',
    {
      header: 'DIGESTIÓN',
      label: 'Digestión',
      options: ['HORRIBLE', 'MALA', 'NORMAL', 'BUENA', 'MUY BUENA', 'PERFECTA']
    }
  ],
  [
    'fatigue',
    {
      header: 'CANSANCIO',
      label: 'Cansancio',
      options: ['NADA', 'POCO', 'MUCHO', 'MUCHÍSIMO']
    }
  ],
  [
    'stress',
    { header: 'ESTRÉS', label: 'Estrés', options: ['AUSENTE', 'BAJO', 'ALTO', 'MUY ALTO'] }
  ],
  ['sleepHours', { header: 'HORAS SUEÑO', label: 'Horas de sueño' }],
  [
    'sleepQuality',
    {
      header: 'CALIDAD SUEÑO',
      label: 'Calidad del sueño',
      options: ['MUY BAJA', 'BAJA', 'ALTA', 'MUY ALTA']
    }
  ]
]

export type CheckInKind = 'weight' | 'measures' | 'review'

/** Cada revisión, con el nombre de su pestaña en la hoja. */
export const CHECK_INS: Record<CheckInKind, { tab: string; label: string; page: string }> = {
  weight: { tab: 'MAPA', label: 'Peso', page: 'peso' },
  measures: { tab: 'PERÍMETROS REVISIÓN', label: 'Medidas', page: 'medidas' },
  review: { tab: 'REVISIÓN SEMANAL', label: 'Revisión semanal', page: 'revision' }
}
export const checkInKinds = Object.keys(CHECK_INS) as CheckInKind[]
export const FOOD_TAB = 'COMIDA Y SUPLEMENTACIÓN'

export interface CheckInWeek {
  week: number
  /** Lunes en que empieza, como AAAA-MM-DD. */
  date: string
  /** Lo que no tiene fila en la hoja queda sin definir. */
  weight?: EditableCell
  measures?: Record<MeasureName, EditableCell>
  review?: Record<ReviewName, EditableCell>
}

export interface CheckIns {
  /** Desde este lunes se avisa de lo que falte: lo anterior a usar la app no se reclama. */
  since: string
  /** De la más antigua a la más reciente. */
  weeks: CheckInWeek[]
}

export interface PendingCheckIn {
  week: CheckInWeek
  kinds: CheckInKind[]
}

// --- Entrenos ---

export interface TrainingSet {
  load: EditableCell
  reps: EditableCell
}

export interface Exercise {
  name: string
  technique: string
  instructions: string
  rest: string
  targetSets: string
  targetReps: string
  intensity: string
  coachNotes: string
  /** Lo hecho la semana anterior, como «70 × 6». */
  previous: string[]
  sets: TrainingSet[]
  notes: EditableCell
}

export interface TrainingDay {
  /** «LUNES», «MARTES»… */
  day: string
  focus: string
  exercises: Exercise[]
}

export interface TrainingWeek {
  tab: string
  days: TrainingDay[]
}

export interface Training extends TrainingWeek {
  /** Todas las pestañas de entreno, en orden. */
  tabs: string[]
}

// --- Comida ---

export interface Macros {
  calories: CellValue
  carbs: CellValue
  fat: CellValue
  protein: CellValue
}

export interface Meal extends Macros {
  name: string
  time: string
  base: string
  alternatives: { label: string; text: string }[]
}

export interface MealPlan {
  title: string
  meals: Meal[]
  target: Macros | null
  /** Agua y sodio. */
  advice: { label: string; text: string }[]
}

export interface Supplement {
  name: string
  about: string
  benefits: string
  when: string
}

export interface Food {
  plans: MealPlan[]
  supplements: Supplement[]
}

// --- Contrato ---

/** new: nunca se ha conectado; expired: hay que volver a dar permiso en Google. */
export type HealthStatus = 'new' | 'expired' | 'connected'

export interface HealthConnection {
  sheetUrl: string
  clientId: string
  clientSecret: string
}

export type HealthErrorCode = 'disconnected' | 'conflict' | 'other'
/** Electron no conserva los datos de un error al pasarlo a la pantalla: van en el resultado. */
export type HealthResult<Value> =
  | { ok: true; value: Value }
  | { ok: false; code: HealthErrorCode; message: string }

/** Error con un mensaje que se puede enseñar tal cual. */
export class HealthError extends Error {
  constructor(
    message: string,
    readonly code: HealthErrorCode = 'other'
  ) {
    super(message)
  }
}

export interface HealthRepository {
  status(): Promise<HealthStatus>
  /** Abre el navegador para dar permiso. Sin datos, vuelve a conectar la misma hoja. */
  connect(connection?: HealthConnection): Promise<void>
  disconnect(): Promise<void>
  checkIns(): Promise<CheckIns>
  /** Sin pestaña, la última en la que hay algo apuntado. */
  training(tab?: string): Promise<Training>
  /** Las últimas semanas usadas y la siguiente, de la más antigua a la más reciente. */
  recentTraining(): Promise<TrainingWeek[]>
  food(): Promise<Food>
  saveCheckIn(kind: CheckInKind, writes: CellWrite[]): Promise<void>
  saveTraining(tab: string, writes: CellWrite[]): Promise<void>
  /** Copia la última pestaña de entreno, sin kilos ni repeticiones, y devuelve la nueva. */
  addTrainingWeek(): Promise<string>
}

// --- Reglas ---

export const isBlank = (value: CellValue | undefined): boolean =>
  value === null || value === undefined || String(value).trim() === ''

/** Mayúsculas, sin tildes ni espacios sobrantes, para comparar textos escritos a mano. */
export const normalize = (value: CellValue | undefined): string =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

/** Celdas de una revisión que rellena el usuario. */
export function checkInCells(week: CheckInWeek, kind: CheckInKind): EditableCell[] {
  if (kind === 'weight') return week.weight ? [week.weight] : []
  return Object.values(week[kind] ?? {})
}

/** Qué falta por rellenar de una semana. Lo que no tiene fila en la hoja no se pide. */
export function missingFields(week: CheckInWeek, kind: CheckInKind): string[] {
  if (kind === 'weight') return week.weight && isBlank(week.weight.value) ? ['Peso'] : []
  if (kind === 'measures') {
    return measureFields
      .filter(([name]) => week.measures && isBlank(week.measures[name].value))
      .map(([, field]) => field.label)
  }
  return reviewFields
    .filter(([name, field]) => !field.optional && week.review && isBlank(week.review[name].value))
    .map(([, field]) => field.label)
}

/** Lo que falta de cada lunes ya llegado. Sigue pendiente hasta que se rellena. */
export function pendingCheckIns({ weeks, since }: CheckIns, today: string): PendingCheckIn[] {
  return weeks
    .filter((week) => week.date >= since && week.date <= today)
    .map((week) => ({
      week,
      kinds: checkInKinds.filter((kind) => missingFields(week, kind).length > 0)
    }))
    .filter(({ kinds }) => kinds.length > 0)
}

/** Lunes de la semana de una fecha AAAA-MM-DD. */
export function mondayOf(date: string): string {
  const day = new Date(date)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}

const WEEKDAYS = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO']

/** Día de la semana de una fecha AAAA-MM-DD, como sale en los entrenos. */
export const weekdayName = (date: string): string => WEEKDAYS[new Date(date).getUTCDay()]!

/**
 * Número de una pestaña de entreno, o null si no lo es. Detrás puede llevar una aclaración, como
 * «37 DESCARGA»; sin comillas ni signos que cambien el sentido de una fórmula.
 */
export function trainingNumber(title: string): number | null {
  const match = /^\s*(\d+)(?:\s[^'$\\]*)?$/.exec(title)
  return match && Number(match[1])
}

export const isStarted = (exercise: Exercise): boolean =>
  exercise.sets.some((set) => !isBlank(set.load.value) || !isBlank(set.reps.value))

export const hasTrainingData = (days: TrainingDay[]): boolean =>
  days.some((day) => day.exercises.some(isStarted))

/**
 * Kilos y repeticiones de otra semana para las celdas aún vacías de un día. Los ejercicios se buscan
 * por nombre, porque la rutina puede haber cambiado de orden.
 */
export function copyableSets(
  day: TrainingDay,
  source: TrainingDay
): { values: [EditableCell, CellValue][]; missing: string[] } {
  const values: [EditableCell, CellValue][] = []
  const missing: string[] = []
  const available = source.exercises.filter(isStarted)
  for (const exercise of day.exercises) {
    // Se saca de la lista por si un ejercicio sale dos veces el mismo día.
    const position = available.findIndex(({ name }) => normalize(name) === normalize(exercise.name))
    const [found] = position < 0 ? [] : available.splice(position, 1)
    if (!found) missing.push(exercise.name)
    exercise.sets.forEach((set, index) => {
      const from = found?.sets[index]
      if (!from) return
      for (const name of ['load', 'reps'] as const) {
        if (isBlank(set[name].value) && !isBlank(from[name].value)) {
          values.push([set[name], from[name].value])
        }
      }
    })
  }
  return { values, missing }
}

/**
 * Si hoy ya toca otra pestaña: la última usada tiene datos de un día posterior, así que es la de la
 * semana pasada. Si lo último apuntado es justo este día, se entiende que es el entreno de hoy,
 * escrito a mano en la hoja.
 */
export function startsNewWeek(days: TrainingDay[], today: string): boolean {
  const position = days.findIndex((day) => day.day === today)
  return position >= 0 && hasTrainingData(days.slice(position + 1))
}
