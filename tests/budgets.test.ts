import { monthPlan, usualSpending } from '@shared/budgets'
import { categorizer } from '@shared/categories'
import {
  subscriptionSchema,
  transactionSchema,
  type Budget,
  type Subscription,
  type Transaction
} from '@shared/money'
import { expect, test } from 'vitest'

let count = 0
const stored = (updatedAt = '') => ({ id: `id${count++}`, createdAt: '', updatedAt })
const spend = (
  concept: string,
  amount: number,
  fields: Record<string, unknown> = {},
  updatedAt?: string
): Transaction => ({
  ...transactionSchema.parse({ type: 'expense', amount, concept, date: '2026-02-05', ...fields }),
  ...stored(updatedAt),
  ...(fields.source ? { source: String(fields.source) } : {})
})
const limit = (category: string, amount: number): Budget => ({ category, amount, ...stored() })
const subscribe = (fields: Record<string, unknown> = {}): Subscription => ({
  ...subscriptionSchema.parse({
    name: 'Series',
    amount: 15,
    cycle: 'monthly',
    billingDate: '2026-01-20',
    account: 'bank',
    reminderDays: 3,
    status: 'active',
    readyFor: null,
    recordedUntil: '2026-02-10',
    members: [],
    notes: null,
    ...fields
  }),
  ...stored()
})
const ana = {
  id: 'ana',
  name: 'Ana',
  share: 5,
  since: '2026-01-01',
  carried: [],
  carriedUntil: null,
  payments: []
}
const TODAY = '2026-02-10'

test('clasifica por lo que ya se ha puesto y, si no, por las palabras', () => {
  const old = spend('COMPRA BAR PEPE 01', 5, { category: 'Trabajo' }, '2026-02-01')
  const recent = spend('COMPRA BAR PEPE 02', 5, { category: 'Regalos' }, '2026-02-02')
  const categoryOf = categorizer([recent, old])
  expect(categoryOf(spend('COMPRA BAR PEPE 03', 5))).toBe('Regalos')
  expect(categoryOf(spend('RESTAURANTE EL PUERTO', 5))).toBe('Restaurantes')
  expect(categoryOf(spend('CINES CENTRO', 5))).toBe('Ocio')
  expect(categoryOf(spend('RESTAURANTE', 5, { category: 'Viaje' }))).toBe('Viaje')
  expect(categoryOf(spend('BARCELONA PARKING', 5))).toBeNull()
  expect(categoryOf(spend('BIZUM CENA', 5, { type: 'income' }))).toBeNull()
})

test('suma lo gastado y lo previsto, sin lo que pagan los demás', () => {
  const dinner = spend('RESTAURANTE', 60, { debtor: 'Luis', debtAmount: 20 })
  const data = {
    transactions: [
      dinner,
      spend('Luis: RESTAURANTE', 20, { type: 'income', source: `debt:${dinner.id}:p` }),
      spend('SUPERMERCADO', 100),
      spend('Nómina', 1000, { type: 'income' }),
      spend('BAR', 9, { date: '2026-01-05' })
    ],
    subscriptions: [subscribe({ members: [ana] })]
  }
  const plan = monthPlan(
    data,
    [limit('Suscripciones', 12), limit('restaurantes', 30)],
    '2026-02',
    TODAY
  )
  expect(
    plan.uses.map(({ budget, spent, planned, left }) => [budget.category, spent, planned, left])
  ).toEqual([
    ['restaurantes', 40, 0, -10],
    ['Suscripciones', 0, 10, 2]
  ])
  expect(plan.uses[0]!.expenses).toEqual([dinner])
  expect(plan.uncategorized.map(({ concept }) => concept)).toEqual(['SUPERMERCADO'])
  // 1000 − 40 de restaurantes, ya por encima − 12 del límite − 100 de lo demás.
  expect(plan.savings).toBe(848)
})

test('propone lo que se gasta de media', () => {
  const data = {
    transactions: [
      spend('CINE', 10, { date: '2026-01-05' }),
      spend('CINE', 25, { date: '2025-12-05' }),
      spend('CINE', 500, { date: '2026-02-05' })
    ],
    subscriptions: [
      subscribe({ members: [ana] }),
      subscribe({ amount: 120, cycle: 'yearly' }),
      subscribe({ amount: 50, status: 'cancelled' })
    ]
  }
  expect(usualSpending(data, 'Ocio', TODAY)).toBe(17.5)
  expect(usualSpending(data, 'Suscripciones', TODAY)).toBe(20)
  expect(usualSpending(data, 'Restaurantes', TODAY)).toBeNull()
})
