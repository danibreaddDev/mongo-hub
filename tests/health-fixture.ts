import type { CellValue, Grid } from '../src/shared/health'

/* Hoja inventada con la misma forma que la del entrenador. */

const SET_HEADERS = ['C', 'R', 'C', 'R', 'C', 'R', 'C', 'R', 'C', 'R']
const TRAINING_HEADERS = [
  '',
  'CATEGORÍA',
  'EJERCICIO',
  'TÉCNICA',
  'NOTAS',
  'DESC',
  'SERIES',
  'REPS',
  ...SET_HEADERS,
  'INTENSIDAD',
  'NOTAS',
  'NOTAS COACH',
  'VÍDEO',
  '',
  'ANTERIOR',
  'ACTUAL',
  'PROGRESO'
]

const exercise = (
  name: string,
  sets: number,
  values: CellValue[] = [],
  notes = '',
  previous = 'x, x, x, x, x'
): CellValue[] => [
  '',
  'GRUPO',
  name,
  'TP Y BO',
  `Indicaciones de ${name}`,
  "2'",
  sets,
  '6-8, 8-10',
  ...values,
  ...Array<CellValue>(10 - values.length).fill(''),
  'RIR 0',
  notes,
  '',
  '',
  '',
  previous
]

/** Dos días, separados por una fila en blanco. */
export const trainingGrid = (filled: boolean): Grid => [
  ['', 'REVISIONES', 'PRIORIDADES'],
  [],
  ['', 'LUNES', 'PUSH', '', '', 'ESQUEMA', '', '', 'SERIE 1', '', 'SERIE 2'],
  TRAINING_HEADERS,
  exercise('PRESS EJEMPLO', 3, filled ? [40, 8, 37.5, 9] : [], '', '40x7, 37,5x8, x, x, x'),
  exercise('FONDOS', 2, filled ? [10, 6] : []),
  [],
  ['x', 'MARTES', 'PULL', '', '', 'ESQUEMA'],
  TRAINING_HEADERS,
  exercise('REMO EJEMPLO', 1, [], 'Con agarre ancho')
]

export const weightGrid: Grid = [
  ['', '', '', '', '', 'DATA GENERAL'],
  ['', 'WEEK', 'FECHA', 'FASE ACTUAL', '', 'PESO', '%', 'KCAL (TD / NTD)'],
  ['', 1, '07/12/2026', 'BULK', 1, 60, '', '2000 / 1800'],
  ['', 2, '14/12/2026', 'BULK', 2, 60.5, 0.5, '2000 / 1800'],
  ['', 3, '21/12/2026', 'BULK', 3, '', '', ''],
  ['', 4, '28/12/2026', 'BULK', 4],
  ['', 5, '04/01/2027']
]

export const measuresGrid: Grid = [
  ['', '', '', '', 'MEDIDAS BÁSICAS', '', '', '', '', '', '', '', '', 'MEDIDAS OPCIONALES'],
  [
    '',
    'WEEK',
    'FECHA',
    'FOTO',
    'BÍCEPS R',
    'BÍCEPS C',
    'TORSO',
    'CINTURA',
    'CADERA',
    'GLÚTEO',
    'MUSLO',
    'GEMELO',
    '',
    'PECHO',
    'GLÚTEOS',
    'GEMELOS'
  ],
  ['', 1, '07/12/2026', 'SI', 30, 31, 90, 70, 80, 85, 50, 33],
  ['', 2, '14/12/2026', 'SI'],
  ['', 3, '21/12/2026', 'SI', 30, 31, 90, 70, 80, 85, 50, 33],
  ['', 4, '28/12/2026'],
  ['', 5, '04/01/2027']
]

const REVIEW_HEADERS = [
  '',
  'WEEK',
  'FECHA',
  'BREVES COMENTARIOS DE LA SEMANA',
  '',
  'FEEDBACK ENTRENO',
  'AGUJETAS (DEL 0 AL 10)',
  'MEDIA DE PASOS SEMANAL',
  'MINUTOS DE CARDIO REALIZADOS (SI TIENES)',
  'CHEAT MEAL SEMANAL',
  '',
  'RENDIMIENTO',
  'MOTIVACIÓN',
  'HAMBRE',
  'DIGESTIÓN',
  'CANSANCIO',
  'ESTRÉS',
  'HORAS SUEÑO',
  'CALIDAD SUEÑO'
]
const REVIEW_ANSWERS = [
  'Buena semana',
  6,
  '',
  '',
  'SÍ',
  '',
  'BUENO',
  'NORMAL',
  'AUSENTE',
  'NORMAL',
  'POCO',
  'BAJO',
  '6-7',
  'ALTA'
]

/** La cabecera se repite, y la fecha de la semana 4 está mal, como puede pasar en la real. */
export const reviewGrid: Grid = [
  ['', 'MICROCICLOS 1-2'],
  REVIEW_HEADERS,
  ['', 1, '07/12/2026', '', '', ...REVIEW_ANSWERS],
  ['', 2, '14/12/2026'],
  [],
  ['', 'MICROCICLOS 3-5'],
  REVIEW_HEADERS,
  ['', 3, '21/12/2026', '', '', ...REVIEW_ANSWERS],
  ['', 4, '30/11/2026'],
  ['', 5, '07/12/2026']
]

const FOOD_HEADERS = [
  '',
  'COMIDAS',
  'HORARIO',
  'CALORÍAS',
  'HIDRATOS',
  'FAT',
  'PRO',
  'COMIDA BASE',
  'ALTENATIVA HIDRATOS',
  'ALTENATIVAS PROTEÍNAS'
]
const plan = (title: string, calories: number): Grid => [
  ['', 'COMIDAS', '', title, '', '', '', '', 'EQUIVALENCIAS'],
  FOOD_HEADERS,
  ['', 'DESAYUNO', '09:00h', 400, 50, 10, 25, '50 g Avena + 1 Plátano', '60 g Pan', '2 Huevos'],
  ['', 'ENTRENAMIENTO', '18:00h', 200, 50, '', '', '50 g Maltodextrina'],
  ['', '', '', 0],
  [],
  ['', '', 'OBJETIVO', calories, 300, 50, 110, 'AGUA', 'SODIO'],
  ['', '', 'RESTANTES', 0, 0, 0, 0, '3 L al día', '2 g por comida'],
  []
]

export const foodGrid: Grid = [
  ['', '', 'COMIDAS USADAS'],
  ...plan('REPARTO RECOMENDADO (ENTRENO)', 2000),
  ...plan('REPARTO RECOMENDADO (DESCANSO)', 1800),
  ['', '', '', '', '', '', '', 'SUPLEMENTACIÓN'],
  ['', '', '', '', '', '', '', 'SUPLEMENTO', '¿QUÉ ES?', ' BENEFICIOS PRINCIPALES', '¿CUANDO TOMAR?'],
  ['', '', '', '', '', '', '', 'CREATINA', 'Un compuesto', 'Más fuerza', 'A cualquier hora'],
  [],
  ['', '', '', '', '', '', '', 'MAGNESIO', 'Un mineral', 'Mejor descanso', 'Antes de cenar'],
  [],
  ['', '', '', '', '', '', '', 'SUPLEMENTACIÓN QUEMAGRASA'],
  ['', '', '', '', '', '', '', 'SUPLEMENTO', '¿QUÉ ES?', ' BENEFICIOS PRINCIPALES', '¿CUANDO TOMAR?']
]

export interface FakeTab {
  id: number
  title: string
  hidden: boolean
  grid: Grid
}

export const fakeTabs = (): FakeTab[] =>
  structuredClone([
    { id: 1, title: 'MAPA', hidden: false, grid: weightGrid },
    { id: 2, title: 'REVISIÓN SEMANAL', hidden: false, grid: reviewGrid },
    // Con un espacio de más: el nombre lo escribe una persona.
    { id: 3, title: 'PERÍMETROS REVISIÓN ', hidden: false, grid: measuresGrid },
    { id: 4, title: 'COMIDA Y SUPLEMENTACIÓN', hidden: false, grid: foodGrid },
    { id: 8, title: '8', hidden: true, grid: trainingGrid(true) },
    { id: 9, title: '9', hidden: false, grid: trainingGrid(true) },
    { id: 10, title: '10', hidden: false, grid: trainingGrid(false) }
  ])
