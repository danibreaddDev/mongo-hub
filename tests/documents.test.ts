import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identitySchema, recordSchema, recordSlot, vehicleSchema } from '@shared/documents'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase } from '../src/main/database'
import {
  documentPath,
  listDocuments,
  removeDocument,
  renameDocument,
  saveDocument
} from '../src/main/document-files'
import { createSqliteStore } from '../src/main/sqlite-store'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mongo-hub-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const bytes = (text: string) => new TextEncoder().encode(text)

test('comprueba la letra del DNI y del NIE', () => {
  const person = { firstName: 'Ana', lastName: 'Prueba' }
  expect(identitySchema.parse({ ...person, number: '12.345.678-z' }).number).toBe('12345678Z')
  expect(identitySchema.parse({ ...person, number: 'X1234567L' }).number).toBe('X1234567L')
  for (const number of ['12345678A', '1234567Z', '']) {
    expect(identitySchema.safeParse({ ...person, number }).success).toBe(false)
  }
})

test('guarda y recupera DNI, vehículos y otros datos', async () => {
  const db = openDatabase(':memory:')
  try {
    const identity = identitySchema.parse({
      number: '12345678Z',
      firstName: 'Ana',
      lastName: 'Prueba',
      expiryDate: '2030-01-31',
      address: ''
    })
    const vehicle = vehicleSchema.parse({ name: 'Seat Ibiza', type: 'car', plate: ' 0000 bbb ' })
    expect(vehicle.plate).toBe('0000 BBB')
    const record = recordSchema.parse({ name: 'Seguridad Social', value: ' 280000000000 ' })

    const identities = createSqliteStore(db, 'documents_identities', identitySchema)
    const vehicles = createSqliteStore(db, 'documents_vehicles', vehicleSchema)
    const records = createSqliteStore(db, 'documents_records', recordSchema)
    await identities.create(identity)
    await vehicles.create(vehicle)
    await records.create(record)
    expect(await identities.list()).toMatchObject([identity])
    expect(await vehicles.list()).toMatchObject([vehicle])
    expect(await records.list()).toMatchObject([{ ...record, value: '280000000000' }])
  } finally {
    db.close()
  }
})

test('sin carpeta no hay documentos', async () => {
  const files = await listDocuments(join(folder, 'no-existe'))
  expect(files).toEqual({
    'dni-front': null,
    'dni-back': null,
    'sip-front': null,
    'sip-back': null,
    cv: null,
    'work-history': null,
    certificate: null
  })
})

test('sustituir un documento descarta el anterior, aunque cambie de formato', async () => {
  const discarded: string[] = []
  const discard = async (path: string) => {
    discarded.push(readFileSync(path, 'utf8'))
    await rm(path)
  }
  await saveDocument(folder, 'cv', 'Mi CV 2025.PDF', bytes('antiguo'), discard)
  await saveDocument(folder, 'cv', 'nuevo.docx', bytes('nuevo'), discard)
  expect(discarded).toEqual(['antiguo'])
  expect(readdirSync(folder)).toEqual(['curriculum_vitae.docx'])
  expect((await listDocuments(folder)).cv).toMatchObject({ name: 'curriculum_vitae.docx', size: 5 })
})

test('si no se puede descartar el anterior, se conserva', async () => {
  await saveDocument(folder, 'cv', 'a.pdf', bytes('antiguo'), rm)
  const locked = () => Promise.reject(new Error('en uso'))
  await expect(saveDocument(folder, 'cv', 'b.pdf', bytes('nuevo'), locked)).rejects.toThrow('en uso')
  expect(readdirSync(folder)).toEqual(['curriculum_vitae.pdf'])
  expect(readFileSync(join(folder, 'curriculum_vitae.pdf'), 'utf8')).toBe('antiguo')
})

test('rechaza formatos que no corresponden', async () => {
  await expect(saveDocument(folder, 'dni-front', 'dni.exe', bytes('x'), rm)).rejects.toThrow('Formato')
  await expect(saveDocument(folder, 'cv', 'cv.png', bytes('x'), rm)).rejects.toThrow('Formato')
  expect(readdirSync(folder)).toEqual([])
})

test('reconoce los archivos copiados a mano y usa el más reciente', async () => {
  writeFileSync(join(folder, 'DNI_Frontal.PNG'), 'viejo')
  writeFileSync(join(folder, 'dni_frontal.jpg'), 'nuevo')
  writeFileSync(join(folder, 'otra_cosa.jpg'), 'x')
  utimesSync(join(folder, 'DNI_Frontal.PNG'), 1000, 1000)
  expect((await listDocuments(folder))['dni-front']?.name).toBe('dni_frontal.jpg')
  expect(await documentPath(folder, 'dni-front')).toBe(join(folder, 'dni_frontal.jpg'))
  for (const slot of ['dni-back', '../secreto', 'toString']) {
    expect(await documentPath(folder, slot)).toBeNull()
  }
})

test('las imágenes de otros datos van con el nombre del dato', async () => {
  const front = recordSlot('Carné de Conducir ', 'front')
  const renamed = recordSlot('Permiso B', 'front')
  await saveDocument(folder, front, 'IMG_1.JPG', bytes('a'), rm)
  expect(readdirSync(folder)).toEqual(['otro_carne_de_conducir_frontal.jpg'])
  expect((await listDocuments(folder))[front]?.size).toBe(1)

  await renameDocument(folder, front, renamed)
  expect(readdirSync(folder)).toEqual(['otro_permiso_b_frontal.jpg'])
  // No pisa la imagen de otro dato.
  await saveDocument(folder, front, 'b.png', bytes('bb'), rm)
  await renameDocument(folder, front, renamed)
  expect((await listDocuments(folder))[renamed]?.size).toBe(1)

  await removeDocument(folder, renamed, rm)
  expect(readdirSync(folder)).toEqual(['otro_carne_de_conducir_frontal.png'])
  for (const slot of ['record-front-../../secreto', 'record-front-', 'record-side-x']) {
    expect(await documentPath(folder, slot)).toBeNull()
  }
  await expect(saveDocument(folder, front, 'x.pdf', bytes('x'), rm)).rejects.toThrow('Formato')
})
