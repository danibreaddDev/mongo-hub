import type { BankData } from '@shared/bank-movements'
import { expectedBalance, upcomingThisMonth } from '@shared/forecast'
import {
  bankMovementSchema,
  subscriptionSchema,
  transactionSchema,
  type Account
} from '@shared/money'
import { expect, test } from 'vitest'

const stored = (id: string) => ({ id, createdAt: '', updatedAt: '' })
const subscription = (name: string, amount: number, day: string, account: Account) => ({
  ...subscriptionSchema.parse({
    name,
    amount,
    cycle: 'monthly',
    billingDate: `2026-01-${day}`,
    account,
    reminderDays: 3,
    status: 'active',
    readyFor: null,
    recordedUntil: '2026-02-10',
    members: [],
    notes: null
  }),
  ...stored(name)
})
const payroll = {
  ...transactionSchema.parse({
    type: 'income',
    amount: 1500,
    concept: 'Nómina',
    date: '2026-01-28',
    repeat: 'monthly'
  }),
  ...stored('nomina')
}
const data = (fields: Partial<BankData> = {}): BankData => ({
  transactions: [payroll],
  subscriptions: [
    subscription('Gimnasio', 30, '14', 'bank'),
    subscription('Música', 10, '20', 'revolut'),
    subscription('Ya cobrada', 99, '05', 'bank')
  ],
  movements: [],
  ...fields
})

test('suma al saldo de cada cuenta lo que le falta este mes', () => {
  const upcoming = upcomingThisMonth(data(), '2026-02-10')
  expect(upcoming.map(({ concept, date }) => [concept, date])).toEqual([
    ['Gimnasio', '2026-02-14'],
    ['Música', '2026-02-20'],
    ['Nómina', '2026-02-28']
  ])
  expect(expectedBalance(100.1, upcoming, 'bank')).toBe(1570.1)
  expect(expectedBalance(100, upcoming, 'revolut')).toBe(90)
})

test('un cobro que el banco ha adelantado no se resta otra vez', () => {
  const movement = {
    ...bankMovementSchema.parse({
      reference: 'r',
      bank: 'cajamar',
      type: 'expense',
      amount: 30,
      concept: 'GIMNASIO',
      date: '2026-02-10',
      linkedTo: null
    }),
    ...stored('m')
  }
  const upcoming = upcomingThisMonth(data({ movements: [movement] }), '2026-02-10')
  expect(upcoming.map(({ concept }) => concept)).toEqual(['Música', 'Nómina'])
})

test('lo que se repite se espera en la cuenta donde llegó la última vez', () => {
  const movement = {
    ...bankMovementSchema.parse({
      reference: 'r',
      bank: 'revolut',
      type: 'income',
      amount: 1500,
      concept: 'NOMINA',
      date: '2026-01-28',
      linkedTo: 'nomina'
    }),
    ...stored('m')
  }
  const upcoming = upcomingThisMonth(data({ movements: [movement] }), '2026-02-10')
  expect(expectedBalance(0, upcoming, 'revolut')).toBe(1490)
  expect(expectedBalance(0, upcoming, 'bank')).toBe(-30)
})
