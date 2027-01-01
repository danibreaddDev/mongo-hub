import { useCallback, useEffect, useState } from 'react'
import type { BankStatus } from '@shared/bank'
import { BANK_READ, bankFailure, bankReader } from './bank'

export interface Banks {
  status: BankStatus | undefined
  failure: string
  refresh: () => Promise<void>
}

/** Estado de los bancos conectados, al día después de cada lectura. */
export function useBanks(): Banks {
  const [status, setStatus] = useState<BankStatus>()
  const [failure, setFailure] = useState('')

  const refresh = useCallback(async () => {
    try {
      setStatus(await bankReader.status())
      setFailure('')
    } catch (error) {
      console.error(error)
      setFailure(bankFailure(error))
    }
  }, [])
  useEffect(() => {
    void refresh()
    const update = () => void refresh()
    window.addEventListener(BANK_READ, update)
    return () => window.removeEventListener(BANK_READ, update)
  }, [refresh])

  return { status, failure, refresh }
}
