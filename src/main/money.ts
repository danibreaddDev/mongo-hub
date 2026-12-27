import type { DatabaseSync } from 'node:sqlite'
import { subscriptionSchema, transactionSchema } from '@shared/money'
import { exposeStore } from './expose-store'
import { createSqliteStore } from './sqlite-store'

export function registerMoneyModule(db: DatabaseSync): void {
  exposeStore(
    'money:transactions',
    createSqliteStore(db, 'money_transactions', transactionSchema, ['repeatAmounts'])
  )
  exposeStore(
    'money:subscriptions',
    createSqliteStore(db, 'money_subscriptions', subscriptionSchema, ['members'])
  )
}
