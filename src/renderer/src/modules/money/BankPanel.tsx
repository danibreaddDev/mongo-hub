import { Landmark, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { BANKS, type BankId, type BankStatus } from '@shared/bank'
import { daysBetween } from '@shared/money'
import { formatDate } from '@shared/fields'
import { localDate } from '@shared/event-dates'
import { bankFailure, bankReader, readBanks } from './bank'
import { BankDialog } from './BankDialog'
import { useMoney } from './MoneyLayout'

/** Días de antelación con los que se avisa de que caduca el permiso. */
const WARN_DAYS = 10

const formatMoment = (moment: string): string =>
  new Date(moment).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })

/** Conexión con el banco. */
export function BankPanel() {
  const { movements, reload } = useMoney()
  const [status, setStatus] = useState<BankStatus>()
  const [connecting, setConnecting] = useState<BankId | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const refresh = useCallback(async () => {
    try {
      setStatus(await bankReader.status())
    } catch (error) {
      setFailure(bankFailure(error))
    }
  }, [])
  // También al llegar movimientos, para enseñar la última lectura.
  useEffect(() => void refresh(), [refresh, movements])

  const read = async () => {
    setBusy(true)
    setFailure('')
    try {
      await readBanks(true)
      await reload()
    } catch (error) {
      console.error(error)
      setFailure(bankFailure(error))
    }
    await refresh()
    setBusy(false)
  }

  if (!status) return null
  const missing = (Object.keys(BANKS) as BankId[]).filter(
    (id) => !status.connections.some(({ bank }) => bank === id)
  )

  return (
    <section className="bank" aria-label="Banco">
      {status.connections.map(({ bank, accounts, syncedAt, expired, validUntil }) => {
        const days = daysBetween(localDate(), localDate(new Date(validUntil)))
        return (
          <div className="bank-row" key={bank}>
            <Landmark size={18} aria-hidden />
            <p>
              <strong>{BANKS[bank].label}</strong>{' '}
              <span className="hint">
                {accounts.map((ending) => ending && `···${ending}`).join(', ')}
                {' · '}
                {expired
                  ? 'El permiso ha caducado'
                  : days <= WARN_DAYS
                    ? `El permiso caduca el ${formatDate(localDate(new Date(validUntil)))}`
                    : syncedAt
                      ? `Actualizado el ${formatMoment(syncedAt)}`
                      : 'Sin leer todavía'}
              </span>
            </p>
            {!expired && (
              <button className="secondary" disabled={busy} onClick={() => void read()}>
                <RefreshCw size={16} aria-hidden /> {busy ? 'Leyendo…' : 'Actualizar'}
              </button>
            )}
            <button className="secondary" disabled={busy} onClick={() => setConnecting(bank)}>
              {expired || days <= WARN_DAYS ? 'Renovar permiso' : 'Gestionar'}
            </button>
          </div>
        )
      })}
      {missing.map((id) => (
        <div className="bank-row" key={id}>
          <Landmark size={18} aria-hidden />
          <p>
            <strong>{BANKS[id].label}</strong>{' '}
            <span className="hint">
              Conéctalo para que tus ingresos y gastos se apunten solos. Solo lectura.
            </span>
          </p>
          <button className="secondary" onClick={() => setConnecting(id)}>
            Conectar
          </button>
        </div>
      ))}
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}

      {connecting && (
        <BankDialog
          bank={connecting}
          status={status}
          onConnected={read}
          onChange={refresh}
          onClose={() => setConnecting(null)}
        />
      )}
    </section>
  )
}
