import { Landmark, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { BANKS, totalBalance, type BankId } from '@shared/bank'
import { daysBetween, formatMoney } from '@shared/money'
import { formatDate } from '@shared/fields'
import { localDate } from '@shared/event-dates'
import { bankFailure, readBanks } from './bank'
import { BankDialog } from './BankDialog'
import { useMoney } from './MoneyLayout'
import type { Banks } from './use-banks'

/** Días de antelación con los que se avisa de que caduca el permiso. */
const WARN_DAYS = 10

const formatMoment = (moment: string): string =>
  new Date(moment).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })

/** Saldo total y conexión con los bancos. */
export function BankPanel({ banks }: { banks: Banks }) {
  const { status, refresh } = banks
  const { reload } = useMoney()
  const [connecting, setConnecting] = useState<BankId | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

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

  if (!status) return banks.failure ? <p role="alert">{banks.failure}</p> : null
  const missing = (Object.keys(BANKS) as BankId[]).filter(
    (id) => !status.connections.some(({ bank }) => bank === id)
  )

  return (
    <section className="bank" aria-label="Saldo y bancos">
      {status.connections.length > 0 && (
        <div className="balance">
          <p>Saldo total en cuenta</p>
          {banks.balance === null ? (
            <p className="hint">
              {status.connections.some(({ expired }) => expired)
                ? 'Renueva el permiso del banco para volver a verlo.'
                : 'Aún no se ha leído. Pulsa «Actualizar».'}
            </p>
          ) : (
            <strong className={banks.balance < 0 ? 'negative' : undefined}>
              {formatMoney(banks.balance)}
            </strong>
          )}
        </div>
      )}
      {status.connections.map(({ bank, accounts, syncedAt, expired, validUntil }) => {
        const days = daysBetween(localDate(), localDate(new Date(validUntil)))
        // Con un solo banco ya es el total.
        const balance =
          expired || status.connections.length < 2 ? null : totalBalance(accounts)
        return (
          <div className="bank-row" key={bank}>
            <Landmark size={18} aria-hidden />
            <p>
              <strong>{BANKS[bank].label}</strong>{' '}
              <span className="hint">
                {accounts.map(({ ending }) => ending && `···${ending}`).join(', ')}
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
            {balance !== null && (
              <p className="bank-balance">
                <span className="hint">Saldo</span> <strong>{formatMoney(balance)}</strong>
              </p>
            )}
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
