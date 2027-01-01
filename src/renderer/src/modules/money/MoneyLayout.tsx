import { useCallback, useEffect, useState } from 'react'
import { Outlet, useOutletContext } from 'react-router'
import type { BankMovement, Budget, Subscription, Transaction } from '@shared/money'
import { supabase } from '../../session/supabase'
import { readBanks } from './bank'
import { loadMoney } from './load-money'
import { moneyRepository } from './repository'

interface MoneyData {
  /** Del más reciente al más antiguo. */
  transactions: Transaction[]
  subscriptions: Subscription[]
  /** Lo leído del banco. */
  movements: BankMovement[]
  /** Límites de gasto al mes. */
  budgets: Budget[]
  /** Vuelve a leer los datos después de guardar o eliminar. */
  reload: () => Promise<void>
}

export const useMoney = () => useOutletContext<MoneyData>()

const failureMessage = (error: unknown): string => {
  // Falta una tabla o una columna: hay alguna migración sin ejecutar.
  if (['PGRST205', '42703'].includes((error as { code?: string } | null)?.code ?? '')) {
    return 'Supabase no está al día. Ejecuta en su SQL Editor los archivos nuevos de supabase/migrations y reinténtalo.'
  }
  return supabase
    ? 'Comprueba tu conexión a internet y vuelve a intentarlo.'
    : 'Prueba a cargarlos otra vez.'
}

export function MoneyLayout() {
  const [data, setData] = useState<Omit<MoneyData, 'reload'>>()
  const [failure, setFailure] = useState('')

  const reload = useCallback(async () => {
    try {
      const [{ transactions, subscriptions, movements }, budgets] = await Promise.all([
        loadMoney(),
        moneyRepository.budgets.list()
      ])
      setData({
        // Los del mismo día conservan el orden en que se apuntaron.
        transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
        subscriptions,
        movements,
        budgets
      })
      setFailure('')
    } catch (error) {
      console.error(error)
      setFailure(failureMessage(error))
    }
  }, [])

  useEffect(() => {
    void reload()
    // El banco tarda más: se ve lo guardado y se añade lo nuevo al llegar.
    readBanks()
      .then(({ added }) => (added > 0 ? reload() : undefined))
      .catch(console.error)
  }, [reload])

  if (failure) {
    return (
      <div className="empty" role="alert">
        <h1>No se han podido leer tus datos monetarios</h1>
        <p>{failure}</p>
        <button className="primary" onClick={() => void reload()}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!data) return null
  return <Outlet context={{ ...data, reload } satisfies MoneyData} />
}
