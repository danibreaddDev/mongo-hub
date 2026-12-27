import {
  addMonths,
  formatMoney,
  monthlyCost,
  nextPayment,
  paymentReminders,
  remindersByAccount,
  subscriptionSchema,
  totalsOf,
  transactionSchema,
  yearlyCost,
  type Subscription
} from '@shared/money'
import { expect, test } from 'vitest'
import { openDatabase } from '../src/main/database'
import { createSqliteStore } from '../src/main/sqlite-store'

const subscription = (fields: Partial<Subscription> = {}): Subscription => ({
  id: 'a',
  name: 'Música',
  amount: 10.99,
  cycle: 'monthly',
  billingDate: '2026-01-31',
  account: 'revolut',
  reminderDays: 3,
  status: 'active',
  readyFor: null,
  recordedUntil: null,
  members: [],
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...fields
})

test('entiende los importes escritos a la española', () => {
  const parse = (amount: string) =>
    transactionSchema.safeParse({ type: 'expense', amount, concept: 'X', date: '2026-12-01' }).data
      ?.amount
  expect(parse('12,99')).toBe(12.99)
  expect(parse('12.99')).toBe(12.99)
  expect(parse(' 1.234,56 € ')).toBe(1234.56)
  expect(parse('1.234')).toBe(1234)
  for (const amount of ['', '0', '-5', '1,234', 'abc', '1e3', '99999999']) {
    expect(parse(amount)).toBeUndefined()
  }
})

test('suma sin errores de decimales', () => {
  expect(
    totalsOf([
      { type: 'income', amount: 0.3 },
      { type: 'expense', amount: 0.1 },
      { type: 'expense', amount: 0.2 }
    ])
  ).toEqual({ income: 0.3, expense: 0.3, balance: 0 })
})

test('cambia de mes y de año', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(addMonths('2026-01', -1)).toBe('2025-12')
  expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
})

test('calcula el próximo cobro', () => {
  const next = (fields: Partial<Subscription>, today: string) =>
    nextPayment(subscription(fields), today)
  expect(next({}, '2026-01-31')).toBe('2026-01-31')
  expect(next({}, '2026-02-01')).toBe('2026-02-28')
  // Después de febrero vuelve al día 31.
  expect(next({}, '2026-03-01')).toBe('2026-03-31')
  expect(next({}, '2025-12-01')).toBe('2026-01-31')
  expect(next({ cycle: 'weekly' }, '2026-02-01')).toBe('2026-02-07')
  expect(next({ cycle: 'quarterly' }, '2026-02-01')).toBe('2026-04-30')
  expect(next({ cycle: 'yearly', billingDate: '2024-02-29' }, '2026-02-01')).toBe('2026-02-28')
})

test('calcula el coste medio', () => {
  const items = [subscription({ amount: 10 }), subscription({ amount: 60, cycle: 'yearly' })]
  expect(yearlyCost(items)).toBe(180)
  expect(monthlyCost(items)).toBe(15)
})

test('avisa solo de los cobros cercanos sin el dinero listo', () => {
  const remind = (fields: Partial<Subscription>, today: string) =>
    paymentReminders([subscription(fields)], today).map((reminder) => reminder.daysLeft)
  expect(remind({}, '2026-01-27')).toEqual([])
  expect(remind({}, '2026-01-28')).toEqual([3])
  expect(remind({}, '2026-01-31')).toEqual([0])
  expect(remind({ status: 'cancelled' }, '2026-01-31')).toEqual([])
  expect(remind({ readyFor: '2026-01-31' }, '2026-01-31')).toEqual([])
  // Haberlo preparado un mes no sirve para el siguiente.
  expect(remind({ readyFor: '2026-01-31' }, '2026-02-27')).toEqual([1])
})

test('junta en un aviso lo que hay que ingresar en Revolut', () => {
  const groups = remindersByAccount(
    paymentReminders(
      [
        subscription({ amount: 0.2 }),
        subscription({ name: 'Series', amount: 0.1, billingDate: '2026-01-30' }),
        subscription({ name: 'Gimnasio', account: 'bank' })
      ],
      '2026-01-29'
    )
  )
  expect(groups.map((group) => group.account)).toEqual(['revolut', 'bank'])
  expect(groups[0]!.title).toBe(`Ten ${formatMoney(0.3)} en Revolut: el primer cobro es mañana`)
  expect(groups[0]!.detail).toBe(
    `Series: ${formatMoney(0.1)} mañana · Música: ${formatMoney(0.2)} en 2 días`
  )
})

test('guarda y recupera movimientos y suscripciones', async () => {
  const db = openDatabase(':memory:')
  try {
    const transaction = transactionSchema.parse({
      type: 'income',
      amount: '1.500,50',
      concept: 'Nómina',
      date: '2026-12-01',
      category: ''
    })
    const input = subscriptionSchema.parse({
      name: 'Música',
      amount: '10,99',
      cycle: 'monthly',
      billingDate: '2026-12-31',
      account: 'revolut',
      reminderDays: '',
      status: 'active'
    })
    expect(input.reminderDays).toBe(3)
    const transactions = createSqliteStore(db, 'money_transactions', transactionSchema, [
      'repeatAmounts'
    ])
    const subscriptions = createSqliteStore(db, 'money_subscriptions', subscriptionSchema, [
      'members'
    ])
    await transactions.create(transaction)
    const { id } = await subscriptions.create(input)
    await subscriptions.update(id, { ...input, readyFor: '2026-12-31' })
    expect(await transactions.list()).toMatchObject([transaction])
    expect(await subscriptions.list()).toMatchObject([{ ...input, readyFor: '2026-12-31' }])
  } finally {
    db.close()
  }
})
