import { z } from 'zod'
import { optionalDate, optionalNumber, optionalText, requiredText } from './fields'
import type { CollectionStore, Stored } from './store'

const ID_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE'

/** Comprueba la letra de control de un DNI o NIE. */
const isValidIdNumber = (number: string): boolean => {
  if (!/^[XYZ\d]\d{7}[A-Z]$/.test(number)) return false
  const digits = number.slice(0, -1).replace(/^[XYZ]/, (letter) => String('XYZ'.indexOf(letter)))
  return ID_LETTERS[Number(digits) % 23] === number.at(-1)
}

export const identitySchema = z.object({
  number: requiredText('Escribe el número')
    .transform((value) => value.replace(/[\s.-]/g, '').toUpperCase())
    .refine(isValidIdNumber, 'El número o la letra no son correctos'),
  firstName: requiredText('Escribe el nombre'),
  lastName: requiredText('Escribe los apellidos'),
  birthDate: optionalDate,
  birthPlace: optionalText(),
  sex: optionalText(20),
  nationality: optionalText(),
  parents: optionalText(),
  address: optionalText(500),
  supportNumber: optionalText(),
  issueDate: optionalDate,
  expiryDate: optionalDate
})

/** Tarjeta sanitaria de la Comunitat Valenciana. */
export const healthCardSchema = z.object({
  number: requiredText('Escribe el número SIP'),
  /** Código de identificación en el Sistema Nacional de Salud. */
  cipsns: optionalText(),
  /** Código de la tarjeta sanitaria europea. */
  cite: optionalText(),
  socialSecurityNumber: optionalText(),
  /** La tarjeta solo indica mes y año. */
  issued: optionalText(20),
  expiryDate: optionalDate,
  doctor: optionalText(),
  nurse: optionalText(),
  healthCenter: optionalText(),
  appointmentPhone: optionalText(),
  emergencyPhone: optionalText()
})

export const VEHICLE_TYPES = ['car', 'motorbike', 'van', 'other'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]
export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  car: 'Coche',
  motorbike: 'Moto',
  van: 'Furgoneta',
  other: 'Otro'
}

/** Admite «45.000 km»: aquí el punto separa los miles, no los decimales. */
const kilometers = (min = 0) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.replace(/[.\s]|km$/gi, '') : value),
    optionalNumber(min, 9_999_999, true)
  )

export const vehicleSchema = z
  .object({
    name: requiredText('Escribe la marca y el modelo'),
    type: z.enum(VEHICLE_TYPES, 'Elige un tipo'),
    plate: requiredText('Escribe la matrícula').toUpperCase(),
    vin: optionalText(),
    registrationDate: optionalDate,
    currentKm: kilometers(),
    /** Último cambio de aceite, y cada cuántos kilómetros toca. */
    oilChangeDate: optionalDate,
    oilChangeKm: kilometers(),
    oilIntervalKm: kilometers(1),
    /** Fecha límite para pasar la próxima ITV. */
    inspectionDate: optionalDate,
    insurer: optionalText(),
    policyNumber: optionalText(),
    insuranceExpiry: optionalDate,
    assistancePhone: optionalText(),
    notes: optionalText(5000)
  })
  .refine(
    ({ currentKm, oilChangeKm }) =>
      currentKm === null || oilChangeKm === null || currentKm >= oilChangeKm,
    {
      path: ['currentKm'],
      message: 'No pueden ser menos que los del último cambio de aceite'
    }
  )

/** Cualquier otro dato útil: carnet de conducir, número de cuenta… */
export const recordSchema = z.object({
  name: requiredText('Escribe qué dato es'),
  value: z.string().trim().min(1, 'Escribe el dato').max(1000, 'Máximo 1000 caracteres'),
  notes: optionalText(5000)
})

export type IdentityInput = z.output<typeof identitySchema>
export type Identity = IdentityInput & Stored
export type HealthCardInput = z.output<typeof healthCardSchema>
export type HealthCard = HealthCardInput & Stored
export type VehicleInput = z.output<typeof vehicleSchema>
export type Vehicle = VehicleInput & Stored
export type PersonalRecordInput = z.output<typeof recordSchema>
export type PersonalRecord = PersonalRecordInput & Stored

/** Contrato de datos del módulo. */
export interface DocumentsRepository {
  /** De DNI y tarjeta sanitaria solo se usa el primero: hay uno de cada. */
  identities: CollectionStore<Identity, IdentityInput>
  healthCards: CollectionStore<HealthCard, HealthCardInput>
  vehicles: CollectionStore<Vehicle, VehicleInput>
  records: CollectionStore<PersonalRecord, PersonalRecordInput>
}

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif']

/** Archivos que guarda el módulo, con el nombre que tienen en su carpeta. */
export const DOCUMENT_FILES = {
  'dni-front': { fileName: 'dni_frontal', extensions: IMAGE_EXTENSIONS },
  'dni-back': { fileName: 'dni_reverso', extensions: IMAGE_EXTENSIONS },
  'sip-front': { fileName: 'sip_frontal', extensions: IMAGE_EXTENSIONS },
  'sip-back': { fileName: 'sip_reverso', extensions: IMAGE_EXTENSIONS },
  cv: { fileName: 'curriculum_vitae', extensions: ['.pdf', '.docx', '.doc'] },
  'work-history': { fileName: 'vida_laboral', extensions: ['.pdf'] },
  certificate: { fileName: 'firma_digital', extensions: ['.p12', '.pfx'] }
} satisfies Record<string, { fileName: string; extensions: string[] }>

export type DocumentSlot = keyof typeof DOCUMENT_FILES
export const DOCUMENT_SLOTS = Object.keys(DOCUMENT_FILES) as DocumentSlot[]

export const CARD_SIDES = ['front', 'back'] as const
export type CardSide = (typeof CARD_SIDES)[number]

/** Imagen opcional de «Otros datos». Va por nombre, para poder copiarla a mano a la carpeta. */
export type RecordSlot = `record-${CardSide}-${string}`
export type FileSlot = DocumentSlot | RecordSlot

/** «Carnet de conducir» → «carnet_de_conducir» */
export const recordKey = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'dato'

export const recordSlot = (name: string, side: CardSide): RecordSlot =>
  `record-${side}-${recordKey(name)}`

/** Nombre y formatos del archivo de un documento, o null si no existe ese documento. */
export function documentFile(slot: string): { fileName: string; extensions: string[] } | null {
  if (Object.hasOwn(DOCUMENT_FILES, slot)) return DOCUMENT_FILES[slot as DocumentSlot]
  const [, side, key] = /^record-(front|back)-([a-z0-9_]+)$/.exec(slot) ?? []
  if (!key) return null
  const fileName = `otro_${key}_${side === 'front' ? 'frontal' : 'reverso'}`
  return { fileName, extensions: IMAGE_EXTENSIONS }
}

/** Documento de «Otros datos» al que corresponde un archivo de la carpeta. */
export function recordSlotOf(fileName: string): RecordSlot | null {
  const [, key, side] = /^otro_([a-z0-9_]+)_(frontal|reverso)\./.exec(fileName.toLowerCase()) ?? []
  return key ? `record-${side === 'frontal' ? 'front' : 'back'}-${key}` : null
}

export interface DocumentFile {
  /** Nombre del archivo en la carpeta. */
  name: string
  size: number
  modifiedAt: string
  /** Dirección para mostrarlo; cambia cuando cambia el archivo. */
  url: string
}

export type DocumentFiles = Record<DocumentSlot, DocumentFile | null> &
  Partial<Record<RecordSlot, DocumentFile | null>>

/** Archivos en la carpeta del proyecto. Nunca se suben a ningún sitio. */
export interface DocumentFileStore {
  list(): Promise<DocumentFiles>
  /** Sustituye al anterior, que va a la papelera. */
  save(slot: FileSlot, name: string, data: ArrayBuffer): Promise<void>
  /** Lo pasa a otro documento, si ese no tiene ya un archivo. */
  rename(from: FileSlot, to: FileSlot): Promise<void>
  /** Lo envía a la papelera. */
  remove(slot: FileSlot): Promise<void>
  /** Pregunta dónde guardar una copia. Devuelve false si se cancela. */
  download(slot: FileSlot): Promise<boolean>
}
