import {
  IGNORED,
  initials,
  mentions,
  readableConcept,
  readMoney,
  resolveMovement,
  revolutTransfers,
  uncountedMovements
} from '@shared/bank-movements'
import {
  bankMovementSchema,
  budgetSchema,
  subscriptionSchema,
  transactionSchema,
  type BankMovementInput,
  type MoneyRepository,
  type SubscriptionInput,
  type TransactionInput
} from '@shared/money'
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

let count = 0
const arrive = (fields: Partial<BankMovementInput>) =>
  repository.bankMovements.create({
    reference: `r${count++}`,
    bank: 'cajamar',
    type: 'expense',
    amount: 10,
    concept: 'COMPRA SUPERMERCADO',
    date: '2026-02-10',
    linkedTo: null,
    ...fields
  })
const note = (fields: Partial<TransactionInput>) =>
  repository.transactions.create(
    transactionSchema.parse({
      type: 'expense',
      amount: 10,
      concept: 'Compra',
      date: '2026-02-10',
      ...fields
    })
  )
const subscribe = (fields: Partial<SubscriptionInput> = {}) =>
  repository.subscriptions.create({
    name: 'Series',
    amount: 15,
    cycle: 'monthly',
    billingDate: '2026-01-10',
    account: 'bank',
    reminderDays: 3,
    status: 'active',
    readyFor: null,
    recordedUntil: '2026-01-31',
    members: [],
    notes: null,
    ...fields
  })
const person = (name: string, fields: object = {}) => ({
  id: name,
  name,
  share: 5,
  since: '2026-01-10',
  carried: [],
  carriedUntil: null,
  payments: [],
  ...fields
})
const read = async (today: string) => {
  const data = await readMoney(repository, today)
  return {
    data,
    list: data.transactions
      .map(({ date, type, amount, concept }) => [date, type, amount, concept])
      .sort()
  }
}

test('reconoce un nombre en el concepto del banco', () => {
  expect(mentions('ABONO NÓMINA EMPRESA SL', 'Nomina')).toBe(true)
  expect(mentions('BIZUM DE LOPEZ GARCIA ANA', 'Ana López')).toBe(true)
  expect(mentions('BIZUM DE ANABEL', 'Ana')).toBe(false)
  expect(mentions('COMPRA', '')).toBe(false)
})

test('lo nuevo se apunta solo y una sola vez', async () => {
  await arrive({})
  await arrive({ type: 'income', amount: 30, concept: 'DEVOLUCION TIENDA' })
  const expected = [
    ['2026-02-10', 'expense', 10, 'COMPRA SUPERMERCADO'],
    ['2026-02-10', 'income', 30, 'DEVOLUCION TIENDA']
  ]
  expect((await read('2026-02-12')).list).toEqual(expected)
  expect((await read('2026-02-12')).list).toEqual(expected)
})

test('si se corta después de apuntarlo, no se apunta otra vez', async () => {
  await arrive({})
  const update = repository.bankMovements.update
  repository.bankMovements.update = async () => {
    throw new Error('sin conexión')
  }
  await expect(readMoney(repository, '2026-02-12')).rejects.toThrow('sin conexión')
  repository.bankMovements.update = update
  expect((await read('2026-02-12')).list).toHaveLength(1)
})

test('un gasto borrado no vuelve', async () => {
  await arrive({})
  const { data } = await read('2026-02-12')
  await repository.transactions.remove(data.transactions[0]!.id)
  expect((await read('2026-02-12')).list).toEqual([])
})

test('se une a lo apuntado a mano, pero dos compras iguales son dos gastos', async () => {
  await note({ date: '2026-02-09' })
  await arrive({})
  await arrive({})
  expect((await read('2026-02-12')).list).toEqual([
    ['2026-02-09', 'expense', 10, 'Compra'],
    ['2026-02-10', 'expense', 10, 'COMPRA SUPERMERCADO']
  ])
})

test('el cobro de una suscripción no se cuenta dos veces y se queda con el importe del banco', async () => {
  await subscribe()
  await arrive({ amount: 16.5, concept: 'RECIBO SERIES 0001', date: '2026-02-12' })
  expect((await read('2026-02-12')).list).toEqual([['2026-02-10', 'expense', 16.5, 'Series']])
})

test('una compra en la misma tienda no cambia el importe de la suscripción', async () => {
  await subscribe({ name: 'Amazon', amount: 5 })
  await arrive({ amount: 35, concept: 'COMPRA AMAZON' })
  expect((await read('2026-02-12')).list).toEqual([
    ['2026-02-10', 'expense', 35, 'COMPRA AMAZON'],
    ['2026-02-10', 'expense', 5, 'Amazon']
  ])
})

test('un cobro de Revolut no se confunde con un gasto igual de este banco', async () => {
  await subscribe({ account: 'revolut' })
  await arrive({ amount: 15, concept: 'RESTAURANTE' })
  expect((await read('2026-02-12')).list).toHaveLength(2)
})

test('si el banco cobra antes de la fecha prevista, espera a que llegue', async () => {
  await subscribe()
  await arrive({ amount: 15, concept: 'PAGO 123', date: '2026-02-08' })
  const early = await read('2026-02-08')
  expect(early.list).toEqual([])
  expect(uncountedMovements(early.data, '2026-02-08')).toHaveLength(1)
  expect((await read('2026-02-10')).list).toEqual([['2026-02-10', 'expense', 15, 'Series']])
})

test('un cobro anterior a la suscripción se apunta con la parte de cada persona', async () => {
  await subscribe({ recordedUntil: '2026-02-20', members: [person('Ana')] })
  await arrive({ amount: 15, concept: 'SERIES' })
  expect((await read('2026-02-20')).list).toEqual([
    ['2026-02-10', 'expense', 15, 'Series'],
    ['2026-02-10', 'income', 5, 'Ana: Series']
  ])
})

test('la nómina toma el importe real sin cambiar el habitual', async () => {
  await note({
    type: 'income',
    amount: 1500,
    concept: 'Nómina',
    date: '2026-01-28',
    repeat: 'monthly'
  })
  await arrive({ type: 'income', amount: 1620, concept: 'ABONO NOMINA SL', date: '2026-02-27' })
  // El 27 aún falta un día para la prevista.
  expect((await read('2026-02-27')).list).toHaveLength(1)
  await read('2026-02-28')
  expect((await read('2026-03-28')).list.map(([date, , amount]) => [date, amount])).toEqual([
    ['2026-01-28', 1500],
    ['2026-02-28', 1620],
    ['2026-03-28', 1500]
  ])
})

test('el pago de una persona salda su deuda sin contar otro ingreso', async () => {
  const { id } = await subscribe({ members: [person('Ana', { since: '2026-02-01' })] })
  await arrive({ type: 'income', amount: 5, concept: 'BIZUM DE ANA', date: '2026-02-12' })
  const expected = [
    ['2026-02-10', 'expense', 15, 'Series'],
    ['2026-02-10', 'income', 5, 'Ana: Series']
  ]
  const { list, data } = await read('2026-02-12')
  expect(list).toEqual(expected)
  const payments = data.subscriptions.find((item) => item.id === id)!.members[0]!.payments
  expect(payments).toMatchObject([{ amount: 5, date: '2026-02-12', charge: '2026-02-10' }])
  expect((await read('2026-02-12')).list).toEqual(expected)
})

test('un pago ya marcado a mano no entra como ingreso nuevo', async () => {
  const payment = { id: 'p', amount: 5, date: '2026-02-11', charge: '2026-02-10' }
  await subscribe({ members: [person('Ana', { since: '2026-02-01', payments: [payment] })] })
  await arrive({ type: 'income', amount: 5, concept: 'BIZUM RECIBIDO', date: '2026-02-12' })
  const { list, data } = await read('2026-02-12')
  expect(list).toHaveLength(2)
  expect(data.movements[0]!.linkedTo).toBe('payment:p')
})

test('el pago de un gasto que te debían se une a él', async () => {
  await note({ amount: 40, concept: 'Cena', date: '2026-02-01', debtor: 'Luis', debtAmount: 20 })
  await arrive({ type: 'income', amount: 20, concept: 'BIZUM LUIS' })
  expect((await read('2026-02-12')).list).toEqual([
    ['2026-02-01', 'expense', 40, 'Cena'],
    ['2026-02-10', 'income', 20, 'Luis: Cena']
  ])
})

test('traspasos y bizums entran solos, sin dar por pagada una deuda que no nombran', async () => {
  const { id } = await subscribe({ members: [person('Ana', { since: '2026-02-01' })] })
  await arrive({ type: 'income', amount: 5, concept: 'BIZUM RECIBIDO' })
  await arrive({ type: 'income', amount: 3, concept: 'BIZUM DE ANA' })
  await arrive({ amount: 100, concept: 'TRASPASO A CUENTA' })
  const { list, data } = await read('2026-02-12')
  expect(list).toHaveLength(5)
  expect(uncountedMovements(data, '2026-02-12')).toEqual([])
  expect(data.subscriptions.find((item) => item.id === id)!.members[0]!.payments).toEqual([])
})

test('el concepto del banco se enseña legible, con las iniciales de quien es', () => {
  expect(readableConcept('BIZUM DE ANA LÓPEZ')).toBe('Bizum de Ana López')
  expect(readableConcept('RECIBO A1234 LUZ')).toBe('Recibo A1234 Luz')
  expect(readableConcept('Cena en McDonald')).toBe('Cena en McDonald')
  expect(initials('BIZUM DE ANA LÓPEZ')).toBe('AL')
  expect(initials('Compra')).toBe('C')
  expect(initials('1234')).toBe('')
})

test('lo de Revolut es un traspaso y no suma, aunque coincida con el importe de un cobro', async () => {
  await subscribe()
  await arrive({ amount: 15, concept: 'REVOLUT**1234* DUBLIN' })
  await arrive({ type: 'income', amount: 20, concept: 'TRANSFERENCIA REVOLUT' })
  await arrive({ amount: 7, concept: 'REVOLUTION BAR' })
  const { list, data } = await read('2026-02-12')
  expect(list).toEqual([
    ['2026-02-10', 'expense', 15, 'Series'],
    ['2026-02-10', 'expense', 7, 'REVOLUTION BAR']
  ])
  expect(
    uncountedMovements(data, '2026-02-12')
      .map(({ name }) => name)
      .sort()
  ).toEqual(['Traspaso a Revolut', 'Traspaso desde Revolut'])
  expect(revolutTransfers(data, '2026-02')).toEqual({ sent: 15, returned: 20 })
  expect(revolutTransfers(data, '2026-03')).toEqual({ sent: 0, returned: 0 })
})

test('lo de Revolut ya apuntado deja de sumar, salvo lo que se haya editado', async () => {
  const before = async (reference: string, concept: string) => {
    const transaction = await note({ concept, source: `bank:${reference}` })
    await arrive({ reference, concept, linkedTo: transaction.id })
    return transaction
  }
  await before('a', 'REVOLUT RECARGA')
  const edited = await before('b', 'REVOLUT TARJETA')
  await new Promise((resolve) => setTimeout(resolve, 5))
  const { id, createdAt: _created, updatedAt: _updated, ...input } = edited
  await repository.transactions.update(id, { ...input, category: 'Ocio' })
  const expected = [['2026-02-10', 'expense', 10, 'REVOLUT TARJETA']]
  expect((await read('2026-02-12')).list).toEqual(expected)
  expect((await read('2026-02-12')).list).toEqual(expected)
})

test('recuerda lo que se decide con cada concepto', async () => {
  await arrive({ concept: 'REVOLUT 1234 RECARGA' })
  const { data } = await read('2026-02-12')
  await resolveMovement(repository, data, data.movements[0]!, { kind: 'ignore' })
  await arrive({ concept: 'REVOLUT 5678 RECARGA', amount: 50 })
  const next = await read('2026-02-12')
  expect(next.list).toEqual([])
  expect(next.data.movements.map(({ linkedTo }) => linkedTo)).toEqual([IGNORED, IGNORED])

  // Si se cambia de idea, vale la última decisión.
  const changed = next.data.movements.find(({ amount }) => amount === 50)!
  await new Promise((resolve) => setTimeout(resolve, 5))
  await resolveMovement(repository, next.data, changed, {
    kind: 'new',
    category: 'Ocio',
    chosen: true
  })
  await arrive({ concept: 'REVOLUT 9012 RECARGA', amount: 70 })
  const last = await read('2026-02-12')
  const chosen = [
    [50, 'Ocio'],
    [70, 'Ocio']
  ]
  const shown = (data: typeof last.data) =>
    data.transactions.map(({ amount, category }) => [amount, category]).sort()
  expect(shown(last.data)).toEqual(chosen)
  expect(shown((await read('2026-02-12')).data)).toEqual(chosen)
})

test('todo lo del banco se ve: sumado en la app o con el motivo por el que no suma', async () => {
  await subscribe({ members: [person('Ana', { since: '2026-02-01' })] })
  await subscribe({ name: 'Gimnasio', amount: 30, billingDate: '2026-01-14' })
  await arrive({})
  await arrive({ type: 'income', amount: 5, concept: 'BIZUM DE ANA' })
  await arrive({ amount: 30, concept: 'GIMNASIO', date: '2026-02-12' })
  await arrive({ amount: 100, concept: 'TRASPASO' })
  const { data } = await read('2026-02-12')
  const transfer = data.movements.find(({ concept }) => concept === 'TRASPASO')!
  await resolveMovement(repository, data, transfer, { kind: 'ignore' })
  const uncounted = uncountedMovements(data, '2026-02-12')
  expect(uncounted.map(({ movement, reason }) => [movement.concept, reason]).sort()).toEqual([
    ['BIZUM DE ANA', 'Pago de suscripción, ya sumado'],
    ['GIMNASIO', 'Ya previsto en Gimnasio'],
    ['TRASPASO', 'No suma']
  ])
  const shown = new Set(data.transactions.map(({ id }) => id))
  const counted = data.movements.filter(({ linkedTo }) => shown.has(linkedTo ?? ''))
  expect(counted.length + uncounted.length).toBe(data.movements.length)
})

test('con los dos bancos, un traspaso llega dos veces y no suma ninguna', async () => {
  await arrive({ amount: 50, concept: 'REVOLUT**1234* DUBLIN' })
  await arrive({ bank: 'revolut', type: 'income', amount: 50, concept: 'Top-up by *1234' })
  await arrive({ bank: 'revolut', type: 'income', amount: 50, concept: 'Payment from Luis' })
  await arrive({ bank: 'revolut', amount: 20, concept: 'Transfer to PRUEBA GARCIA' })
  await arrive({ type: 'income', amount: 20, concept: 'TRANSFERENCIA DE GARCIA PRUEBA' })
  await arrive({ bank: 'revolut', amount: 10, concept: 'Cafetería' })
  await arrive({ type: 'income', amount: 10, concept: 'DEVOLUCION TIENDA' })
  const { list, data } = await read('2026-02-12')
  expect(list).toEqual([
    ['2026-02-10', 'expense', 10, 'Cafetería'],
    ['2026-02-10', 'income', 10, 'DEVOLUCION TIENDA'],
    ['2026-02-10', 'income', 50, 'Payment from Luis']
  ])
  expect(
    uncountedMovements(data, '2026-02-12')
      .map(({ name }) => name)
      .sort()
  ).toEqual([
    'Traspaso a Cajamar',
    'Traspaso a Revolut',
    'Traspaso desde Cajamar',
    'Traspaso desde Revolut'
  ])
  expect(revolutTransfers(data, '2026-02')).toEqual({ sent: 50, returned: 20 })
})

test('un traspaso deja de sumar cuando llega el otro lado, y lo siguiente no se ignora solo', async () => {
  const concept = 'Payment from PRUEBA GARCIA'
  await arrive({ bank: 'revolut', type: 'income', amount: 40, concept })
  expect((await read('2026-02-12')).list).toHaveLength(1)
  await arrive({ amount: 40, concept: 'TRANSFERENCIA REVOLUT', date: '2026-02-09' })
  expect((await read('2026-02-12')).list).toEqual([])
  await arrive({ bank: 'revolut', type: 'income', amount: 15, concept })
  expect((await read('2026-02-12')).list).toEqual([['2026-02-10', 'income', 15, concept]])
})

test('lo que se paga con Revolut se une a sus suscripciones, no a las del otro banco', async () => {
  await subscribe()
  await subscribe({ name: 'Música', account: 'revolut' })
  await arrive({ bank: 'revolut', amount: 15, concept: 'Tienda' })
  const { data } = await read('2026-02-12')
  const linked = data.transactions.find(({ id }) => id === data.movements[0]!.linkedTo)
  expect(linked?.concept).toBe('Música')
})
