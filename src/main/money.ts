import type { DatabaseSync } from 'node:sqlite'
import {
  bankMovementSchema,
  budgetSchema,
  subscriptionSchema,
  transactionSchema
} from '@shared/money'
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
  exposeStore(
    'money:bank-movements',
    createSqliteStore(db, 'money_bank_movements', bankMovementSchema)
  )
  exposeStore('money:budgets', createSqliteStore(db, 'money_budgets', budgetSchema))
}
