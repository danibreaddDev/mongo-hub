import { vehicleSchema } from '@shared/documents'
import { maintenanceOf } from '@shared/vehicle-maintenance'
import { expect, test } from 'vitest'

const vehicle = (fields: object) =>
  vehicleSchema.parse({ name: 'Seat Ibiza', type: 'car', plate: '0000BBB', ...fields })
const maintenance = (fields: object) => maintenanceOf(vehicle(fields), '2026-12-27')

test('los kilómetros admiten el punto de los miles', () => {
  expect(vehicle({ currentKm: '45.000' }).currentKm).toBe(45000)
  expect(vehicle({ currentKm: '120 500 km' }).currentKm).toBe(120500)
  expect(vehicle({ currentKm: '' }).currentKm).toBeNull()
  const parse = (fields: object) =>
    vehicleSchema.safeParse({ name: 'A', type: 'car', plate: 'B', ...fields })
  expect(parse({ currentKm: 'muchos' }).success).toBe(false)
  expect(parse({ oilIntervalKm: '0' }).success).toBe(false)
  const backwards = parse({ currentKm: '1000', oilChangeKm: '2000' })
  expect(backwards.error?.issues[0]?.path).toEqual(['currentKm'])
})

test('calcula el próximo cambio de aceite por kilómetros', () => {
  const oil = (currentKm: string) =>
    maintenance({ currentKm, oilChangeKm: '30.000', oilIntervalKm: '15.000' })[0]
  expect(oil('32.000')).toEqual({
    name: 'Cambio de aceite',
    status: 'ok',
    left: 13000,
    remaining: 'Faltan 13.000 km',
    due: 'A los 45.000 km'
  })
  expect(oil('44.000')).toMatchObject({ status: 'soon' })
  expect(oil('45.000')).toMatchObject({ status: 'soon', remaining: 'Toca ahora' })
  expect(oil('45.500')).toMatchObject({ status: 'overdue', remaining: 'Te has pasado 500 km' })
  expect(oil('')).toMatchObject({ status: 'ok', remaining: 'Añade los kilómetros actuales' })
})

test('avisa de la ITV y del seguro por fecha', () => {
  const itv = (inspectionDate: string) => maintenance({ inspectionDate })[0]
  expect(itv('2027-12-27')).toMatchObject({ status: 'ok', remaining: 'Faltan 12 meses' })
  expect(itv('2027-01-26')).toMatchObject({ status: 'soon', remaining: 'Faltan 30 días' })
  expect(itv('2026-12-28')).toMatchObject({ status: 'soon', remaining: 'Falta 1 día' })
  expect(itv('2026-12-27')).toMatchObject({ status: 'soon', remaining: 'Hoy es el último día' })
  expect(itv('2026-12-26')).toMatchObject({ status: 'overdue', remaining: 'Venció hace 1 día' })
  expect(maintenance({ insuranceExpiry: '2027-03-01' })).toMatchObject([
    { name: 'Seguro', due: '01/03/2027' }
  ])
})

test('sin datos no muestra nada', () => {
  expect(maintenance({ currentKm: '1000', oilChangeKm: '500' })).toEqual([])
})
