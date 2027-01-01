import {
  debtIncome,
  paymentIncome,
  pendingCharges,
  plannedCharges,
  plannedRepeats,
  readAndRecord,
  recordingStart,
  repeatAfterEdit,
  isShareDue,
  sharesOfCharge,
  type Repeated
} from '@shared/charges'
import { expenseDebts, peopleDebts, uncoveredPayments } from '@shared/debts'
import {
  bankMovementSchema,
  budgetSchema,
  subscriptionSchema,
  transactionSchema,
  type MoneyRepository,
  type Subscription,
  type SubscriptionInput,
  type TransactionInput
} from '@shared/money'
import { amountChanges, occurrencesOf } from '@shared/year-amounts'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openDatabase } from '../src/main/database'
import { createSqliteStore } from '../src/main/sqlite-store'

let db: DatabaseSync
let repository: MoneyRepository
beforeEach(() => {
  db = openDatabase(':memory:')
  repository = {
    transactions: createSqliteStore(db, 'money_transactions', transactionSchema, ['repeatAmounts']),
    subscriptions: createSqliteStore(db, 'money_subscriptions', subscriptionSchema, ['members']),
    bankMovements: createSqliteStore(db, 'money_bank_movements', bankMovementSchema),
    budgets: createSqliteStore(db, 'money_budgets', budgetSchema)
  }
})
afterEach(() => db.close())

const input = (fields: Partial<SubscriptionInput> = {}): SubscriptionInput => ({
  name: 'Series',
  amount: 15,
  cycle: 'monthly',
  billingDate: '2026-01-10',
  account: 'revolut',
  reminderDays: 3,
  status: 'active',
  readyFor: null,
  recordedUntil: '2026-01-31',
  members: [],
  notes: null,
  ...fields
})
const add = (fields?: Partial<SubscriptionInput>) => repository.subscriptions.create(input(fields))
const change = ({ id, createdAt: _c, updatedAt: _u, ...rest }: Subscription, fields: object) =>
  repository.subscriptions.update(id, { ...rest, ...fields })
const recorded = async (today: string) => {
  const { transactions } = await readAndRecord(repository, today)
  return transactions.map(({ date, amount }) => [date, amount]).sort()
}

test('apunta el importe completo de cada cobro que haya llegado, una sola vez', async () => {
  await add()
  expect(await recorded('2026-02-09')).toEqual([])
  expect(await recorded('2026-02-10')).toEqual([['2026-02-10', 15]])
  expect(await recorded('2026-02-10')).toEqual([['2026-02-10', 15]])
  // Varios meses sin abrir la app.
  expect(await recorded('2026-04-20')).toEqual([
    ['2026-02-10', 15],
    ['2026-03-10', 15],
    ['2026-04-10', 15]
  ])
  expect((await repository.transactions.list())[0]).toMatchObject({
    type: 'expense',
    concept: 'Series',
    category: 'Suscripciones'
  })
})

test('una subida de precio no cambia lo ya apuntado', async () => {
  await add()
  const { subscriptions } = await readAndRecord(repository, '2026-02-10')
  await change(subscriptions[0]!, { amount: 18 })
  expect(await recorded('2026-03-10')).toEqual([
    ['2026-02-10', 15],
    ['2026-03-10', 18]
  ])
})

test('un gasto borrado no vuelve a aparecer', async () => {
  await add()
  const { transactions } = await readAndRecord(repository, '2026-02-10')
  await repository.transactions.remove(transactions[0]!.id)
  expect(await recorded('2026-02-11')).toEqual([])
})

test('las que ya existían empiezan a contar hoy, sin rellenar lo anterior', async () => {
  await add({ recordedUntil: null })
  expect(await recorded('2026-05-09')).toEqual([])
  expect(await recorded('2026-05-10')).toEqual([['2026-05-10', 15]])
  await add({ name: 'Música', recordedUntil: null, billingDate: '2026-03-11' })
  expect(await recorded('2026-05-11')).toHaveLength(2)
})

test('no apunta cobros anteriores a la primera fecha', async () => {
  await add({ cycle: 'weekly', billingDate: '2026-03-02' })
  expect(await recorded('2026-02-28')).toEqual([])
  expect(await recorded('2026-03-09')).toHaveLength(2)
})

test('una cancelada no apunta nada, y al reactivarla no rellena el hueco', async () => {
  const saved = await add({ status: 'cancelled' })
  expect(await recorded('2026-05-15')).toEqual([])
  const start = recordingStart(saved, 'active', '2026-06-10')
  await change(saved, { status: 'active', recordedUntil: start })
  expect(await recorded('2026-06-10')).toEqual([['2026-06-10', 15]])
  expect(recordingStart(undefined, 'active', '2026-06-10')).toBe('2026-06-09')
  expect(recordingStart(saved, 'cancelled', '2026-06-10')).toBe('2026-01-31')
})

test('si se corta a medias, la siguiente vez lo completa sin repetir', async () => {
  await add()
  const { update } = repository.subscriptions
  repository.subscriptions.update = () => Promise.reject(new Error('sin conexión'))
  await expect(readAndRecord(repository, '2026-03-10')).rejects.toThrow('sin conexión')
  repository.subscriptions.update = update
  expect(await recorded('2026-03-10')).toHaveLength(2)
})

test('un mismo cobro no se puede guardar dos veces', async () => {
  const [charge] = pendingCharges(await add(), '2026-02-10')
  await repository.transactions.create(charge!)
  await expect(repository.transactions.create(charge!)).rejects.toThrow('UNIQUE')
})

test('cada mes muestra lo que falta por cobrar, hasta que se cancela', async () => {
  const saved = await add()
  const dates = (month: string, item = saved) =>
    plannedCharges(item, month, '2026-02-10').map(({ date }) => date)
  // El de hoy ya está apuntado, y lo pasado no se prevé.
  expect(dates('2026-01')).toEqual([])
  expect(dates('2026-02')).toEqual([])
  expect(dates('2026-03')).toEqual(['2026-03-10'])
  expect(dates('2031-07')).toEqual(['2031-07-10'])
  expect(dates('2026-03', { ...saved, status: 'cancelled' })).toEqual([])
  expect(dates('2026-03', { ...saved, cycle: 'quarterly' })).toEqual([])
  expect(dates('2026-04', { ...saved, cycle: 'quarterly' })).toEqual(['2026-04-10'])
  expect(dates('2027-01', { ...saved, cycle: 'yearly' })).toEqual(['2027-01-10'])
  expect(dates('2026-03', { ...saved, billingDate: '2026-05-31' })).toEqual([])
  expect(dates('2026-06', { ...saved, billingDate: '2026-05-31' })).toEqual(['2026-06-30'])
})

const salary = (fields: Partial<TransactionInput> = {}): TransactionInput => ({
  type: 'income',
  amount: 1500,
  concept: 'Nómina',
  date: '2026-01-31',
  category: 'Nómina',
  source: null,
  repeat: 'monthly',
  repeatFrom: null,
  repeatAmount: null,
  repeatAmounts: {},
  debtor: null,
  debtAmount: null,
  notes: null,
  ...fields
})
const edit = async (id: string, fields: Partial<TransactionInput>) => {
  const saved = (await repository.transactions.list()).find((item) => item.id === id)!
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = saved
  return repository.transactions.update(id, { ...rest, ...fields })
}
const latest = async () => (await repository.transactions.list()).find((item) => item.repeat)!

test('un ingreso que se repite se apunta solo, sin perder el día 31', async () => {
  await repository.transactions.create(salary())
  expect(await recorded('2026-02-27')).toEqual([['2026-01-31', 1500]])
  expect(await recorded('2026-02-28')).toHaveLength(2)
  expect(await recorded('2026-02-28')).toHaveLength(2)
  expect(await recorded('2026-04-30')).toEqual([
    ['2026-01-31', 1500],
    ['2026-02-28', 1500],
    ['2026-03-31', 1500],
    ['2026-04-30', 1500]
  ])
  // Solo lo lleva el último.
  const repeated = (await repository.transactions.list()).filter((item) => item.repeat)
  expect(repeated.map(({ date }) => date)).toEqual(['2026-04-30'])
})

test('una subida vale desde el último, y al quitarla o borrarlo deja de repetirse', async () => {
  await repository.transactions.create(salary())
  await readAndRecord(repository, '2026-02-28')
  await edit((await latest()).id, { amount: 1600 })
  expect(await recorded('2026-03-31')).toEqual([
    ['2026-01-31', 1500],
    ['2026-02-28', 1600],
    ['2026-03-31', 1600]
  ])
  await repository.transactions.remove((await latest()).id)
  expect(await recorded('2026-06-30')).toHaveLength(2)
})

test('si se corta a medias, la repetición no se duplica', async () => {
  await repository.transactions.create(salary())
  const { update } = repository.transactions
  repository.transactions.update = () => Promise.reject(new Error('sin conexión'))
  await expect(readAndRecord(repository, '2026-02-28')).rejects.toThrow('sin conexión')
  repository.transactions.update = update
  expect(await recorded('2026-03-31')).toHaveLength(3)
})

test('lo que falta por llegar de un ingreso sale como previsto', async () => {
  const saved = await repository.transactions.create(salary())
  const dates = (month: string, item = saved, today = '2026-01-31') =>
    plannedRepeats(item, month, today).map(({ date }) => date)
  expect(dates('2026-01')).toEqual([])
  expect(dates('2026-02')).toEqual(['2026-02-28'])
  expect(dates('2026-03')).toEqual(['2026-03-31'])
  expect(dates('2026-02', { ...saved, repeat: null })).toEqual([])
  expect(dates('2026-02', { ...saved, repeat: 'yearly' })).toEqual([])
  expect(dates('2027-01', { ...saved, repeat: 'yearly' })).toEqual(['2027-01-31'])
  // Con fecha futura, el primero es él mismo.
  expect(dates('2026-01', saved, '2026-01-02')).toEqual([])
})

test('al cambiar la fecha se cuenta desde la nueva, y al cambiar el ciclo se olvidan los importes', () => {
  const own = { repeatAmount: 1400, repeatAmounts: { '2026-06': 3000 } }
  const previous = salary({ date: '2026-02-28', repeatFrom: '2026-01-31', ...own })
  const after = (date: string, repeat: 'monthly' | 'yearly') =>
    repeatAfterEdit(previous, { date, repeat })
  expect(after('2026-02-28', 'monthly')).toEqual({ repeatFrom: '2026-01-31', ...own })
  expect(after('2026-02-25', 'monthly')).toEqual({ repeatFrom: null, ...own })
  expect(after('2026-02-28', 'yearly')).toEqual({
    repeatFrom: null,
    repeatAmount: null,
    repeatAmounts: {}
  })
})

/** Cambia importes como el formulario y devuelve los del año. */
const setAmounts = async (usual: number, amounts: Record<string, number>, today: string) => {
  const before = (await latest()) as Repeated
  const occurrences = occurrencesOf(before, await repository.transactions.list(), 2026, today)
  for (const { id, input } of amountChanges(before, occurrences, usual, amounts)) {
    await repository.transactions.update(id, input)
  }
  const after = (await latest()) as Repeated
  return occurrencesOf(after, await repository.transactions.list(), 2026, today).map(
    ({ amount }) => amount
  )
}

test('cada mes puede tener su importe, y los demás siguen con el habitual', async () => {
  await repository.transactions.create(salary({ date: '2026-08-31' }))
  await readAndRecord(repository, '2026-09-30')
  // Agosto y septiembre están apuntados; de octubre a diciembre es lo previsto.
  const amounts = { '2026-08-31': 1450, '2026-09-30': 1550, '2026-10-31': 1700 }
  expect(await setAmounts(1500, amounts, '2026-09-30')).toEqual([1450, 1550, 1700, 1500, 1500])
  expect(await recorded('2026-11-30')).toEqual([
    ['2026-08-31', 1450],
    ['2026-09-30', 1550],
    ['2026-10-31', 1700],
    ['2026-11-30', 1500]
  ])
  expect(await latest()).toMatchObject({ repeatAmount: null, repeatAmounts: {} })
})

test('cambiar el habitual respeta lo apuntado y los meses con importe propio', async () => {
  await repository.transactions.create(salary({ date: '2026-09-30' }))
  await setAmounts(1500, { '2026-12-30': 3000 }, '2026-09-30')
  expect(await setAmounts(1600, {}, '2026-09-30')).toEqual([1500, 1600, 1600, 3000])
  expect(await recorded('2026-10-30')).toEqual([
    ['2026-09-30', 1500],
    ['2026-10-30', 1600]
  ])
  // Volver al habitual en un mes.
  expect(await setAmounts(1600, { '2026-12-30': 1600 }, '2026-10-30')).toEqual([
    1500, 1600, 1600, 1600
  ])
})

test('sin cambios no hay nada que guardar', async () => {
  await repository.transactions.create(salary())
  const saved = (await latest()) as Repeated
  expect(amountChanges(saved, occurrencesOf(saved, [saved], 2026, '2026-01-31'), 1500, {})).toEqual([])
})

const dinner = (fields: Partial<TransactionInput> = {}) =>
  repository.transactions.create(
    salary({ type: 'expense', concept: 'Cena', amount: 40, repeat: null, debtor: 'Ana', ...fields })
  )
const pay = (amount: number, id: string) => ({ id, amount, date: '2026-02-01', charge: null })

test('un gasto que debe alguien queda pendiente hasta que lo paga', async () => {
  const expense = await dinner({ debtAmount: 20.3 })
  const debts = async () =>
    expenseDebts(await repository.transactions.list()).map(({ debt }) => debt)
  expect(await debts()).toEqual([20.3])
  const first = await repository.transactions.create(debtIncome(expense, pay(5.1, 'p1')))
  expect(first).toMatchObject({ type: 'income', amount: 5.1, concept: 'Ana: Cena' })
  expect(await debts()).toEqual([15.2])
  const last = await repository.transactions.create(debtIncome(expense, pay(15.2, 'p2')))
  expect(await debts()).toEqual([])
  // Si el pago era un error, al borrar el ingreso vuelve la deuda.
  await repository.transactions.remove(last.id)
  expect(await debts()).toEqual([15.2])
})

test('sin importe debe el gasto entero, y se suma a lo de sus suscripciones', async () => {
  await dinner()
  await dinner({ debtor: 'Luis', amount: 3 })
  await dinner({ debtor: null })
  await dinner({ type: 'income' })
  const member = { id: 'm', name: ' ana ', share: 5, since: '2026-02-01', carried: [] }
  const shared = await add({ members: [{ ...member, carriedUntil: null, payments: [] }] })
  const people = peopleDebts([shared], await repository.transactions.list(), '2026-02-10')
  expect(people.map(({ name, total }) => [name.trim(), total])).toEqual([
    ['ana', 45],
    ['Luis', 3]
  ])
})

test('un gasto repetido se debe cada vez', async () => {
  await dinner({ concept: 'Alquiler', repeat: 'monthly', debtAmount: 10 })
  const { transactions } = await readAndRecord(repository, '2026-03-31')
  expect(expenseDebts(transactions).map(({ debt }) => debt)).toEqual([10, 10, 10])
})

test('nadie puede deber más de lo que costó el gasto', () => {
  const form = { type: 'expense', amount: '10', concept: 'X', date: '2026-01-01', debtor: 'Ana' }
  expect(transactionSchema.safeParse({ ...form, debtAmount: '10,01' }).success).toBe(false)
  expect(transactionSchema.parse({ ...form, debtAmount: '7,50' }).debtAmount).toBe(7.5)
  expect(transactionSchema.parse({ ...form, debtAmount: '' }).debtAmount).toBeNull()
})

const person = (id: string, name: string, fields: object = {}) => ({
  id, name, share: 5, since: '2026-01-10', carried: [], carriedUntil: null, payments: [], ...fields
})
const summary = async (today: string) =>
  (await readAndRecord(repository, today)).transactions
    .map(({ type, date, amount, concept }) => [type, date, amount, concept])
    .sort()

test('la parte de cada persona entra como ingreso el día del cobro, y no se repite', async () => {
  await add({ members: [person('a', 'Ana'), person('b', 'Luis', { since: '2026-03-01' })] })
  const february = [
    ['expense', '2026-02-10', 15, 'Series'],
    ['income', '2026-02-10', 5, 'Ana: Series']
  ]
  // Los cobros anteriores, que no están como gasto, tampoco entran como ingreso.
  expect(await summary('2026-02-10')).toEqual(february)
  expect(await summary('2026-02-10')).toEqual(february)
  expect(await summary('2026-03-10')).toEqual([
    february[0],
    ['expense', '2026-03-10', 15, 'Series'],
    february[1],
    ['income', '2026-03-10', 5, 'Ana: Series'],
    ['income', '2026-03-10', 5, 'Luis: Series']
  ])
})

test('un pago ya apuntado como ingreso no cuenta dos veces', async () => {
  // 5 € del cobro de enero, que no está como gasto, y 3 € del de febrero.
  const payment = { id: 'p', amount: 8, date: '2026-02-12', charge: null }
  const ana = person('a', 'Ana', { payments: [payment] })
  const saved = await add({ members: [ana], recordedUntil: '2026-02-10' })
  const charge = pendingCharges({ ...saved, recordedUntil: '2026-01-31' }, '2026-02-10')[0]!
  await repository.transactions.create(charge)
  await repository.transactions.create(paymentIncome(saved, ana, payment)!)
  const expected = [
    ['expense', '2026-02-10', 15, 'Series'],
    ['income', '2026-02-10', 5, 'Ana: Series'],
    ['income', '2026-02-12', 5, 'Ana: Series']
  ]
  expect(await summary('2026-02-15')).toEqual(expected)
  expect(await summary('2026-02-15')).toEqual(expected)
})

test('de un pago solo cuenta lo que no estaba ya como ingreso', async () => {
  const payments = [
    { id: 'march', amount: 5, date: '2026-03-12', charge: '2026-03-10' },
    { id: 'rest', amount: 20, date: '2026-03-13', charge: null }
  ]
  const saved = await add({ members: [person('a', 'Ana', { payments })] })
  const parts = uncoveredPayments(
    saved,
    saved.members[0]!,
    (date) => date === '2026-03-10',
    '2026-03-15'
  )
  // Debía enero y febrero; lo que sobra es un adelanto.
  expect([...parts]).toEqual([['march', 0], ['rest', 10]])
})

test('lo previsto de una compartida incluye lo que toca a cada persona', async () => {
  const members = [
    person('a', 'Ana'),
    person('b', 'Luis', { since: '2026-04-01' }),
    person('c', 'Eva', { share: 0 })
  ]
  const saved = await add({ members })
  const planned = (month: string) =>
    plannedCharges(saved, month, '2026-02-10').map(({ type, amount }) => [type, amount])
  expect(planned('2026-03')).toEqual([['expense', 15], ['income', 5]])
  expect(planned('2026-04')).toEqual([['expense', 15], ['income', 5], ['income', 5]])
})

test('al borrar un cobro se van sus ingresos, y mientras exista no se pueden quitar', async () => {
  const saved = await add({ members: [person('a', 'Ana')] })
  const { transactions } = await readAndRecord(repository, '2026-02-10')
  const charge = transactions.find(({ type }) => type === 'expense')!
  const shares = sharesOfCharge(charge, transactions)
  expect(shares).toHaveLength(1)
  expect(isShareDue(shares[0]!, transactions, [saved])).toBe(true)
  expect(isShareDue(shares[0]!, shares, [saved])).toBe(false)
  expect(isShareDue(shares[0]!, transactions, [])).toBe(false)
  for (const { id } of [...shares, charge]) await repository.transactions.remove(id)
  expect(await summary('2026-02-11')).toEqual([])
})

test('lo que paga una persona es un ingreso', () => {
  const payment = { id: 'x', amount: 5, date: '2026-02-12', charge: null }
  expect(paymentIncome({ name: 'Series' }, { name: 'Ana' }, payment)).toMatchObject({
    type: 'income',
    amount: 5,
    concept: 'Ana: Series',
    date: '2026-02-12',
    source: 'payment:x'
  })
  // Los apuntados antes de este cambio no se convierten en ingresos.
  expect(paymentIncome({ name: 'S' }, { name: 'A' }, { ...payment, id: null })).toBeNull()
})
