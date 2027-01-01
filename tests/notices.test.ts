import type { BankConnection } from '@shared/bank'
import { vehicleSchema } from '@shared/documents'
import { budgetSchema, subscriptionSchema, transactionSchema } from '@shared/money'
import { eventSchema } from '@shared/music'
import {
  bankNotices,
  cardNotices,
  checkInNotices,
  eventNotices,
  moneyNotices,
  vehicleNotices
} from '@shared/notices'
import { expect, test } from 'vitest'

const TODAY = '2027-01-10'
const stored = (id: string) => ({ id, createdAt: '', updatedAt: '' })
const plain = (text: string | undefined) => text?.replace(/\s/g, ' ')

const vehicle = (fields: object) => ({
  ...vehicleSchema.parse({ name: 'Seat Ibiza', type: 'car', plate: '0000BBB', ...fields }),
  ...stored('v')
})
const subscription = (fields: object) => ({
  ...subscriptionSchema.parse({
    name: 'Música',
    amount: 10,
    cycle: 'monthly',
    billingDate: '2026-01-12',
    account: 'revolut',
    status: 'active',
    recordedUntil: TODAY,
    ...fields
  }),
  ...stored('s')
})
const expense = (fields: object) => ({
  ...transactionSchema.parse({
    type: 'expense',
    amount: 90,
    concept: 'Cena',
    category: 'Restaurantes',
    date: '2027-01-05',
    ...fields
  }),
  ...stored('t')
})
const budget = (amount: number) => ({
  ...budgetSchema.parse({ category: 'Restaurantes', amount }),
  ...stored('b')
})
const data = (fields: object = {}) => ({
  transactions: [],
  subscriptions: [],
  movements: [],
  ...fields
})

test('avisa del aceite, la ITV y el seguro solo cuando se acercan o se pasan', () => {
  const levels = (fields: object) =>
    vehicleNotices([vehicle(fields)], TODAY).map(({ level, title }) => [level, title])
  const oil = { oilChangeKm: '30.000', oilIntervalKm: '15.000' }
  expect(levels({ ...oil, currentKm: '32.000', inspectionDate: '2027-12-01' })).toEqual([])
  expect(levels({ ...oil, currentKm: '44.500' })).toEqual([['soon', 'Cambio de aceite · Seat Ibiza']])
  expect(levels({ ...oil, currentKm: '45.000' })).toEqual([['now', 'Cambio de aceite · Seat Ibiza']])
  expect(levels({ inspectionDate: TODAY, insuranceExpiry: '2027-01-20' })).toEqual([
    ['now', 'ITV · Seat Ibiza'],
    ['soon', 'Seguro · Seat Ibiza']
  ])
  expect(levels(oil)).toEqual([['pending', 'Cambio de aceite · Seat Ibiza']])
  expect(vehicleNotices([vehicle({ ...oil, currentKm: '44.250' })], TODAY)[0]).toMatchObject({
    figure: 'Faltan 750 km',
    progress: { done: 0.95 }
  })
})

test('avisa del DNI con tres meses', () => {
  expect(cardNotices({ expiryDate: '2027-05-01' }, { expiryDate: null }, TODAY)).toEqual([])
  expect(cardNotices({ expiryDate: '2027-03-01' }, undefined, TODAY)).toMatchObject([
    { level: 'soon', title: 'Renovar DNI' }
  ])
  expect(cardNotices(undefined, { expiryDate: '2027-01-01' }, TODAY)).toMatchObject([
    { level: 'now', title: 'Renovar Tarjeta sanitaria' }
  ])
})

test('avisa de los límites desde el 80 % y al pasarse', () => {
  const limits = (amount: number) =>
    moneyNotices(data({ transactions: [expense({})] }), [budget(amount)], TODAY).map(
      ({ level, figure, progress }) => [level, plain(figure), progress?.done]
    )
  expect(limits(200)).toEqual([])
  expect(limits(100)).toEqual([['soon', 'Te quedan 10,00 €', 0.9]])
  expect(limits(50)).toEqual([['now', 'Te pasas 40,00 €', 1]])
})

test('avisa de los cobros sin el dinero listo y de lo que te deben', () => {
  const notices = (fields: object, transactions: object[] = []) =>
    moneyNotices(data({ subscriptions: [subscription(fields)], transactions }), [], TODAY)
  expect(notices({})).toMatchObject([{ level: 'soon', to: '/monetario/suscripciones' }])
  expect(notices({ billingDate: '2026-01-11' })).toMatchObject([{ level: 'now' }])
  expect(notices({ readyFor: '2027-01-12' })).toEqual([])
  expect(
    notices({ readyFor: '2027-01-12' }, [expense({ debtor: 'Ana', debtAmount: 30 })])
  ).toMatchObject([{ level: 'pending', to: '/monetario/deudas' }])
})

test('avisa del permiso del banco y de las cuentas sin dinero', () => {
  const connection = (fields: Partial<BankConnection>): BankConnection => ({
    bank: 'revolut',
    accounts: [{ ending: '1234', balance: 100 }],
    validUntil: '2027-06-01T12:00:00Z',
    syncedAt: null,
    expired: false,
    ...fields
  })
  const notices = (fields: Partial<BankConnection>) =>
    bankNotices(
      { configured: true, connections: [connection(fields)] },
      data({ subscriptions: [subscription({})] }),
      TODAY
    ).map(({ level, title, figure }) => [level, title, plain(figure)])
  expect(notices({})).toEqual([])
  expect(notices({ expired: true })).toEqual([['now', 'Permiso de Revolut', 'Ha caducado']])
  expect(notices({ validUntil: '2027-01-15T12:00:00Z' })).toEqual([
    ['soon', 'Permiso de Revolut', 'Caduca en 5 días']
  ])
  expect(notices({ accounts: [{ ending: '', balance: 4 }] })).toEqual([
    ['soon', 'No llega a fin de mes · Revolut', 'Faltarán unos 6,00 €']
  ])
  expect(notices({ accounts: [{ ending: '1234', balance: -1 }] })).toEqual([
    ['now', 'Revolut ···1234 está en negativo', '-1,00 €']
  ])
})

test('las revisiones son para hoy el lunes y después quedan pendientes', () => {
  const week = (number: number, date: string, value: number | null) => ({
    week: number,
    date,
    weight: { cell: `A${number}`, key: 'peso', value }
  })
  const checkIns = {
    since: '2027-01-04',
    weeks: [week(1, '2026-12-28', null), week(2, '2027-01-04', null), week(3, '2027-01-11', null)]
  }
  expect(checkInNotices(checkIns, '2027-01-11')).toMatchObject([
    { level: 'pending', detail: 'Peso', to: '/salud/peso?semana=2' },
    { level: 'now', to: '/salud/peso?semana=3' }
  ])
  expect(checkInNotices({ ...checkIns, weeks: [week(2, '2027-01-04', 70)] }, TODAY)).toEqual([])
})

test('recuerda los eventos de la próxima semana y los que están en marcha', () => {
  const event = (fields: object) => ({
    ...eventSchema.parse({ name: 'Festival', type: 'festival', ...fields }),
    ...stored('e')
  })
  const titles = (fields: object) =>
    eventNotices([event(fields)], TODAY).map(({ level, figure }) => [level, figure])
  expect(titles({ date: '2027-01-18' })).toEqual([])
  expect(titles({ date: '2027-01-17' })).toEqual([['soon', 'En 7 días']])
  expect(titles({ date: '2027-01-09', endDate: '2027-01-11' })).toEqual([['now', 'Hoy']])
  expect(titles({ date: '2027-01-09' })).toEqual([])
})
