import { subscriptionSchema, transactionSchema, type Transaction } from '@shared/money'
import { axisTicks, yearSummary } from '@shared/year-summary'
import { expect, test } from 'vitest'

const stored = { createdAt: '', updatedAt: '' }
let count = 0
const item = (type: string, amount: number, date: string, fields: object = {}): Transaction => ({
  ...transactionSchema.parse({ type, amount, date, concept: 'X', ...fields }),
  ...stored,
  id: String(count++)
})
const music = {
  ...subscriptionSchema.parse({
    name: 'Música',
    amount: 10,
    cycle: 'monthly',
    billingDate: '2026-01-15',
    account: 'bank',
    status: 'active',
    recordedUntil: '2026-10-31'
  }),
  ...stored,
  id: 'musica'
}

test('suma cada mes del año y separa lo previsto', () => {
  const summary = yearSummary(
    [
      item('income', 1000, '2026-10-31', { repeat: 'monthly' }),
      item('expense', 0.1, '2026-03-01'),
      item('expense', 0.2, '2026-03-31'),
      item('expense', 99, '2025-12-31'),
      item('expense', 99, '2027-01-01')
    ],
    [music],
    2026,
    '2026-10-31'
  )
  expect(summary.months).toHaveLength(12)
  expect(summary.months[2]).toMatchObject({ month: '2026-03', income: 0, expense: 0.3 })
  expect(summary.months[9]).toMatchObject({ income: 1000, planned: { income: 0, expense: 0 } })
  expect(summary.months[11]).toMatchObject({
    income: 1000,
    expense: 10,
    balance: 990,
    planned: { income: 1000, expense: 10 }
  })
  expect(summary).toMatchObject({ income: 3000, expense: 20.3, balance: 2979.7 })
  expect(summary.planned).toMatchObject({ income: 2000, expense: 20 })
})

test('agrupa por categoría sin distinguir mayúsculas, de más a menos', () => {
  const { categories } = yearSummary(
    [
      item('expense', 5, '2026-01-01', { category: 'Ocio' }),
      item('expense', 20, '2026-01-02', { category: 'Comida' }),
      item('expense', 30, '2026-05-02', { category: 'comida' }),
      item('expense', 7, '2026-05-02'),
      item('income', 9, '2026-05-02', { category: 'Comida' })
    ],
    [],
    2026,
    '2026-12-31'
  )
  expect(categories.expense).toEqual([
    { name: 'Comida', amount: 50 },
    { name: 'Sin categoría', amount: 7 },
    { name: 'Ocio', amount: 5 }
  ])
  expect(categories.income).toEqual([{ name: 'Comida', amount: 9 }])
})

test('el eje usa pasos redondos y cubre el máximo', () => {
  expect(axisTicks(0)).toEqual([0])
  expect(axisTicks(1600)).toEqual([0, 500, 1000, 1500, 2000])
  expect(axisTicks(2000)).toEqual([0, 500, 1000, 1500, 2000])
  expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8])
})
