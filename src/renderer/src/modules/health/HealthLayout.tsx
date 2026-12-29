import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useOutletContext } from 'react-router'
import { localDate } from '@shared/event-dates'
import { formatDate } from '@shared/fields'
import {
  CHECK_INS,
  HealthError,
  pendingCheckIns,
  type CheckIns,
  type HealthStatus
} from '@shared/health'
import { ConnectPage } from './ConnectPage'
import { healthRepository } from './repository'
import { clearAllDrafts } from './training-drafts'
import { writeSession } from './workout-session'

interface HealthData {
  checkIns: CheckIns
  /** Vuelve a leer la hoja después de guardar. */
  reload: () => Promise<void>
  /** Para los fallos de las páginas que leen por su cuenta: puede haber que conectar otra vez. */
  onError: (error: unknown) => string
}

export const useHealth = () => useOutletContext<HealthData>()

export const errorMessage = (error: unknown): string =>
  error instanceof HealthError ? error.message : 'Ha fallado algo. Inténtalo de nuevo.'

export function HealthLayout() {
  const [status, setStatus] = useState<HealthStatus>()
  const [checkIns, setCheckIns] = useState<CheckIns>()
  const [failure, setFailure] = useState('')

  const onError = useCallback((error: unknown): string => {
    console.error(error)
    if (error instanceof HealthError && error.code === 'disconnected') setStatus('expired')
    return errorMessage(error)
  }, [])

  const reload = useCallback(async () => {
    try {
      const next = await healthRepository.status()
      if (next === 'connected') setCheckIns(await healthRepository.checkIns())
      else setCheckIns(undefined)
      setStatus(next)
      setFailure('')
    } catch (error) {
      setFailure(onError(error))
    }
  }, [onError])

  useEffect(() => void reload(), [reload])

  if (status === 'new' || status === 'expired') {
    return <ConnectPage expired={status === 'expired'} onChange={reload} />
  }
  if (failure && !checkIns) {
    return (
      <div className="empty" role="alert">
        <h1>No se ha podido leer la hoja</h1>
        <p>{failure}</p>
        <button className="primary" onClick={() => void reload()}>
          Reintentar
        </button>{' '}
        <DisconnectButton onDone={reload} />
      </div>
    )
  }
  if (!checkIns) return <p className="hint">Leyendo tu hoja de Google…</p>

  return (
    <>
      {failure && (
        <p className="field-error training-failure" role="alert">
          {failure}
        </p>
      )}
      <PendingNotice checkIns={checkIns} />
      <Outlet context={{ checkIns, reload, onError } satisfies HealthData} />
      <footer className="sheet-footer">
        Conectado con tu hoja de Google.{' '}
        <button className="link" onClick={() => void reload()}>
          Volver a leerla
        </button>{' '}
        · <DisconnectButton onDone={reload} />
      </footer>
    </>
  )
}

function DisconnectButton({ onDone }: { onDone: () => Promise<void> }) {
  const disconnect = async () => {
    if (!window.confirm('¿Desconectar la hoja? No se borra nada de lo que hay en ella.')) return
    await healthRepository.disconnect().catch(console.error)
    clearAllDrafts()
    writeSession(null)
    await onDone()
  }
  return (
    <button className="link" onClick={() => void disconnect()}>
      Desconectar
    </button>
  )
}

/** Lo que falta de cada lunes. No desaparece hasta que se rellena. */
function PendingNotice({ checkIns }: { checkIns: CheckIns }) {
  const pending = pendingCheckIns(checkIns, localDate())
  if (pending.length === 0) return null
  return (
    <div className="notice">
      <div>
        <strong>Te falta por rellenar</strong>
        <ul className="pending">
          {pending.map(({ week, kinds }) => (
            <li key={week.week}>
              Lunes {formatDate(week.date)}:{' '}
              {kinds.map((kind, index) => (
                <span key={kind}>
                  {index > 0 && ' · '}
                  <Link to={`/salud/${CHECK_INS[kind].page}?semana=${week.week}`}>
                    {CHECK_INS[kind].label}
                  </Link>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
