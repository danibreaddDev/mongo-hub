import { Landmark, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { bankAccount, BANKS, type BankId } from '@shared/bank'
import { expectedBalance, type Upcoming } from '@shared/forecast'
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

/** El saldo de cada cuenta, sin sumarlos, y la conexión con los bancos. */
export function BankPanel({ banks, upcoming }: { banks: Banks; upcoming: Upcoming[] }) {
  const { status, refresh } = banks
  const { reload } = useMoney()
  const [connecting, setConnecting] = useState<BankId | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const read = async () => {
    setBusy(true)
    setFailure('')
    try {
      const { failure: partial } = await readBanks(true)
      if (partial) setFailure(partial)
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
        <ul className="balances">
          {status.connections.flatMap(({ bank, accounts, syncedAt, expired, validUntil }) => {
            const days = daysBetween(localDate(), localDate(new Date(validUntil)))
            return accounts.map(({ ending, balance }, index) => {
              // Si hay varias en el mismo banco, no se sabe en cuál caerá lo previsto.
              const expected =
                balance === null || accounts.length > 1
                  ? null
                  : expectedBalance(balance, upcoming, bankAccount(bank))
              return (
                <li className="balance" key={`${bank}-${index}`}>
                  <p>
                    {BANKS[bank].label} {ending && <small>···{ending}</small>}
                  </p>
                  {expired || balance === null ? (
                    <p className="hint">
                      {expired
                        ? 'El permiso ha caducado. Renuévalo para volver a ver el saldo.'
                        : syncedAt
                          ? 'El banco no ha dado el saldo.'
                          : 'Aún no se ha leído. Pulsa «Actualizar».'}
                    </p>
                  ) : (
                    <>
                      <strong className={balance < 0 ? 'negative' : undefined}>
                        {formatMoney(balance)}
                      </strong>
                      {expected !== null && (
                        <p>
                          A fin de mes, unos{' '}
                          <b className={expected < 0 ? 'negative' : undefined}>{formatMoney(expected)}</b>
                        </p>
                      )}
                    </>
                  )}
                  <footer>
                    <span className="hint">
                      {!expired &&
                        (days <= WARN_DAYS
                          ? `El permiso caduca el ${formatDate(localDate(new Date(validUntil)))}`
                          : syncedAt && `Actualizado el ${formatMoment(syncedAt)}`)}
                    </span>
                    {index === 0 && (
                      <button
                        className="secondary"
                        aria-label={`${expired || days <= WARN_DAYS ? 'Renovar permiso' : 'Gestionar'}: ${BANKS[bank].label}`}
                        disabled={busy}
                        onClick={() => setConnecting(bank)}
                      >
                        {expired || days <= WARN_DAYS ? 'Renovar permiso' : 'Gestionar'}
                      </button>
                    )}
                  </footer>
                </li>
              )
            })
          })}
        </ul>
      )}
      {status.connections.some(({ expired }) => !expired) && (
        <p className="hint bank-foot">
          <span>
            La estimación parte del saldo de hoy y cuenta solo lo previsto en esa cuenta, no los gastos
            del día a día.
          </span>
          <button className="secondary" disabled={busy} onClick={() => void read()}>
            <RefreshCw size={16} aria-hidden /> {busy ? 'Leyendo…' : 'Actualizar'}
          </button>
        </p>
      )}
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
