import { subscriptionSchema, transactionSchema, type MoneyRepository } from '@shared/money'
import { supabase } from '../../session/supabase'
import { createSupabaseStore } from '../../session/supabase-store'

/** Único punto de acceso a los datos: Supabase si está configurado; si no, local. */
export const moneyRepository: MoneyRepository = supabase
  ? {
      transactions: createSupabaseStore(supabase, 'money_transactions', transactionSchema),
      subscriptions: createSupabaseStore(supabase, 'money_subscriptions', subscriptionSchema)
    }
  : window.hub.money
