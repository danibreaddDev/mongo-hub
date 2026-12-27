import {
  carryDebts,
  debtSummary,
  memberCharges,
  memberDebt,
  nextCharge,
  nextDebtNotice,
  peopleDebts,
  totalOwed
} from '@shared/debts'
import {
  formatMoney,
  paymentsBetween,
  subscriptionSchema,
  type Member,
  type Subscription
} from '@shared/money'
import { expect, test } from 'vitest'
import { openDatabase } from '../src/main/database'
import { createSqliteStore } from '../src/main/sqlite-store'

const member = (fields: Partial<Member> = {}): Member => ({
  id: 'ana',
  name: 'Ana',
  share: 5,
  since: '2026-01-01',
  carried: [],
  carriedUntil: null,
  payments: [],
  ...fields
})

const subscription = (fields: Partial<Subscription> = {}): Subscription => ({
  id: 'a',
  name: 'Series',
  amount: 15,
  cycle: 'monthly',
  billingDate: '2026-01-10',
  account: 'revolut',
  reminderDays: 3,
  status: 'active',
  readyFor: null,
  recordedUntil: null,
  members: [member()],
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...fields
})

/** Guarda unos cambios como lo hace el formulario. */
const save = (
  previous: Subscription,
  changes: Partial<Subscription>,
  today: string
): Subscription => {
  const next = { ...previous, ...changes }
  return { ...next, members: carryDebts(previous, next, today) }
}
const debtOf = (item: Subscription, today: string) => memberDebt(item, item.members[0]!, today)

test('cuenta los cobros entre dos fechas', () => {
  const count = (cycle: Subscription['cycle'], billingDate: string, from: string, to: string) =>
    paymentsBetween({ cycle, billingDate }, from, to).length
  expect(count('monthly', '2026-01-10', '2026-01-10', '2026-03-10')).toBe(3)
  expect(count('monthly', '2026-01-10', '2026-01-11', '2026-03-09')).toBe(1)
  // La fecha de referencia puede ser posterior a los cobros que se cuentan.
  expect(count('monthly', '2026-12-31', '2026-01-01', '2026-06-30')).toBe(6)
  expect(count('weekly', '2026-12-28', '2026-12-01', '2026-12-31')).toBe(4)
  expect(count('yearly', '2010-05-01', '2026-01-01', '2026-12-31')).toBe(1)
  expect(count('monthly', '2000-01-31', '2026-01-01', '2026-12-31')).toBe(12)
  expect(count('monthly', '2060-01-31', '2026-01-01', '2026-12-31')).toBe(12)
  expect(count('monthly', '2026-01-10', '2026-05-01', '2026-04-01')).toBe(0)
})

test('la deuda se acumula con cada cobro y baja con cada pago', () => {
  expect(debtOf(subscription(), '2026-01-09')).toBe(0)
  expect(debtOf(subscription(), '2026-01-10')).toBe(5)
  expect(debtOf(subscription(), '2026-03-15')).toBe(15)
  const paid = subscription({
    members: [member({ payments: [{ id: null, amount: 12.5, date: '2026-03-01', charge: null }] })]
  })
  expect(debtOf(paid, '2026-03-15')).toBe(2.5)
  expect(debtOf(paid, '2026-02-15')).toBe(-2.5)
})

test('marca cada mes como pagado, a medias o pendiente', () => {
  const statuses = (paid: number[]) =>
    memberCharges(
      subscription(),
      member({ payments: paid.map((amount) => ({ id: null, amount, date: '2026-04-01', charge: null })) }),
      '2026-04-15'
    ).map(({ date, pending }) => [date, pending])
  expect(statuses([])).toEqual([
    ['2026-04-10', 5],
    ['2026-03-10', 5],
    ['2026-02-10', 5],
    ['2026-01-10', 5]
  ])
  // Los pagos cubren primero los meses más antiguos.
  expect(statuses([5, 7.5])).toEqual([
    ['2026-04-10', 5],
    ['2026-03-10', 2.5],
    ['2026-02-10', 0],
    ['2026-01-10', 0]
  ])
  expect(statuses([30]).every(([, pending]) => pending === 0)).toBe(true)
})

test('se puede marcar un cobro concreto en todos los ciclos', () => {
  for (const [cycle, billingDate, today, dates, next] of [
    ['weekly', '2026-03-02', '2026-03-16', ['2026-03-16', '2026-03-09', '2026-03-02'], '2026-03-23'],
    ['monthly', '2026-01-31', '2026-03-31', ['2026-03-31', '2026-02-28', '2026-01-31'], '2026-04-30'],
    ['quarterly', '2026-01-10', '2026-08-01', ['2026-07-10', '2026-04-10', '2026-01-10'], '2026-10-10'],
    ['biannual', '2026-01-10', '2027-02-01', ['2027-01-10', '2026-07-10', '2026-01-10'], '2027-07-10'],
    ['yearly', '2026-05-01', '2028-05-01', ['2028-05-01', '2027-05-01', '2026-05-01'], '2029-05-01']
  ] as const) {
    const item = subscription({ cycle, billingDate })
    const pay = (amount: number) =>
      memberCharges(
        item,
        member({ since: billingDate, payments: [{ id: null, amount, date: today, charge: dates[1] }] }),
        today
      )
    // Solo se marca el del medio: ni el anterior ni el siguiente.
    expect(pay(5).map(({ date, pending }) => [date, pending])).toEqual([
      [dates[0], 5],
      [dates[1], 0],
      [dates[2], 5]
    ])
    expect(pay(2).map(({ pending }) => pending)).toEqual([5, 3, 5])
    // Lo que sobra cubre lo más antiguo.
    expect(pay(8).map(({ pending }) => pending)).toEqual([5, 0, 2])
    expect(nextCharge(item, member(), today)).toBe(next)
  }
  expect(nextCharge(subscription(), member({ share: 0 }), '2026-03-01')).toBeNull()
  expect(nextCharge(subscription({ status: 'cancelled' }), member(), '2026-03-01')).toBeNull()
})

test('lo pendiente de los cobros suma siempre la deuda', () => {
  const payments = [
    { id: null, amount: 5, date: '2026-04-01', charge: '2026-03-10' },
    // El cobro indicado ya no existe: cuenta como un pago sin cobro.
    { id: null, amount: 3, date: '2026-04-01', charge: '2020-01-01' }
  ]
  const charges = memberCharges(subscription(), member({ payments }), '2026-04-15')
  expect(charges.map(({ pending }) => pending)).toEqual([5, 0, 5, 2])
  expect(memberDebt(subscription(), member({ payments }), '2026-04-15')).toBe(12)
})

test('al cambiar la parte, cada mes conserva lo que tocaba', () => {
  const changed = save(subscription(), { members: [member({ share: 7 })] }, '2026-02-15')
  expect(
    memberCharges(changed, changed.members[0]!, '2026-03-10').map(({ date, amount }) => [date, amount])
  ).toEqual([
    ['2026-03-10', 7],
    ['2026-02-10', 5],
    ['2026-01-10', 5]
  ])
})

test('cambiar la parte no cambia lo que ya se debía', () => {
  const changed = save(subscription(), { members: [member({ share: 7 })] }, '2026-03-10')
  expect(debtOf(changed, '2026-03-10')).toBe(15)
  expect(debtOf(changed, '2026-04-10')).toBe(22)
  const left = save(changed, { members: [{ ...changed.members[0]!, share: 0 }] }, '2026-04-20')
  expect(debtOf(left, '2026-12-31')).toBe(22)
})

test('cambiar el ciclo conserva la deuda anterior', () => {
  const changed = save(subscription(), { cycle: 'yearly' }, '2026-03-15')
  expect(debtOf(changed, '2026-12-31')).toBe(15)
  expect(debtOf(changed, '2027-01-10')).toBe(20)
})

test('una suscripción cancelada conserva la deuda, y al reactivarla sigue sumando', () => {
  const cancelled = save(subscription(), { status: 'cancelled' }, '2026-03-15')
  expect(debtOf(cancelled, '2026-12-31')).toBe(15)
  const again = save(cancelled, { status: 'active' }, '2026-06-10')
  expect(debtOf(again, '2026-06-10')).toBe(20)
  expect(debtOf(again, '2026-07-10')).toBe(25)
})

test('cancelar y reactivar el mismo día no cobra dos veces', () => {
  const cancelled = save(subscription(), { status: 'cancelled' }, '2026-03-10')
  expect(debtOf(save(cancelled, { status: 'active' }, '2026-03-10'), '2026-03-10')).toBe(15)
})

test('corregir la fecha vuelve a calcular la deuda', () => {
  const fixed = save(
    subscription(),
    { members: [member({ since: '2026-03-01' })] },
    '2026-03-15'
  )
  expect(debtOf(fixed, '2026-03-15')).toBe(5)
})

test('guardar sin cambios no altera nada', () => {
  const same = save(subscription(), { name: 'Otra' }, '2026-03-15')
  expect(same.members).toEqual([member()])
})

test('junta lo que debe cada persona entre sus suscripciones', () => {
  const items = [
    subscription(),
    subscription({
      id: 'b',
      name: 'Música',
      members: [
        member({ id: 'x', name: ' ana ', share: 2 }),
        member({
          id: 'y',
          name: 'Luis',
          share: 0,
          carried: [{ date: '2025-12-10', amount: 30 }],
          carriedUntil: '2026-01-01'
        }),
        member({ id: 'z', name: 'Eva', share: 1, payments: [{ id: null, amount: 9, date: '2026-01-01', charge: null }] })
      ]
    })
  ]
  const people = peopleDebts(items, [], '2026-01-31')
  expect(people.map(({ name, total }) => [name, total])).toEqual([
    ['Luis', 30],
    ['Ana', 7],
    ['Eva', -8]
  ])
  expect(totalOwed(items, '2026-01-31')).toBe(37)
  expect(debtSummary(people)).toEqual({
    total: 37,
    title: `Te deben ${formatMoney(37)}`,
    detail: `Luis: ${formatMoney(30)} · Ana: ${formatMoney(7)}`
  })
  expect(debtSummary(people.slice(2))).toBeNull()
})

test('avisa cuando sube la deuda y cada semana', () => {
  const last = { date: '2026-01-10', total: 5 }
  expect(nextDebtNotice(null, 5, '2026-01-10')).toEqual({ due: true, notice: last })
  expect(nextDebtNotice(last, 5, '2026-01-16').due).toBe(false)
  expect(nextDebtNotice(last, 5, '2026-01-17').due).toBe(true)
  expect(nextDebtNotice(last, 10, '2026-01-11').due).toBe(true)
  expect(nextDebtNotice(last, 0, '2026-01-11')).toEqual({ due: false, notice: null })
  // Tras un pago parcial, el siguiente aumento se nota aunque no llegue a lo de antes.
  const partial = nextDebtNotice(last, 1, '2026-01-11')
  expect(partial).toEqual({ due: false, notice: { date: '2026-01-10', total: 1 } })
  expect(nextDebtNotice(partial.notice, 4, '2026-01-12').due).toBe(true)
})

test('valida y guarda las personas', async () => {
  const form = (members: unknown[]) =>
    subscriptionSchema.safeParse({
      name: 'Series',
      amount: '15',
      cycle: 'monthly',
      billingDate: '2026-01-10',
      account: 'bank',
      reminderDays: '3',
      status: 'active',
      members: JSON.stringify(members)
    })
  const person = { id: 'a', name: ' Ana ', share: '7,50', since: '2026-01-01' }
  const input = form([person]).data!
  expect(input.members).toEqual([member({ id: 'a', share: 7.5 })])
  expect(form([{ ...person, share: '15,01' }]).error?.issues[0]?.path).toEqual(['members'])
  expect(form([{ ...person, name: '' }]).success).toBe(false)
  expect(form([{ ...person, share: '' }]).success).toBe(false)

  const db = openDatabase(':memory:')
  try {
    const store = createSqliteStore(db, 'money_subscriptions', subscriptionSchema, ['members'])
    await store.create(input)
    expect((await store.list())[0]!.members).toEqual(input.members)
  } finally {
    db.close()
  }
})
