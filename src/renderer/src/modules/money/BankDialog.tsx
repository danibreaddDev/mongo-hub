import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BANKS, BankError, type BankId, type BankStatus } from '@shared/bank'
import { defaultSince } from '@shared/bank-movements'
import { localDate } from '@shared/event-dates'
import { TextField } from '../../components/Field'
import { bankFailure, bankReader } from './bank'

const NO_ERRORS = {}

interface BankDialogProps {
  bank: BankId
  status: BankStatus
  onConnected: () => Promise<void>
  onChange: () => Promise<void>
  onClose: () => void
}

/** Conexión con un banco: la aplicación de Enable Banking, el permiso y la dirección de vuelta. */
export function BankDialog({ bank, status, onConnected, onChange, onClose }: BankDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { label } = BANKS[bank]
  const connected = status.connections.some((item) => item.bank === bank)
  const alone = status.connections.length < 2
  const [step, setStep] = useState<'setup' | 'open' | 'finish'>(
    status.configured ? 'open' : 'setup'
  )
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setFailure('')
    try {
      await action()
    } catch (error) {
      console.error(error)
      setFailure(bankFailure(error))
    }
    setBusy(false)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    void run(async () => {
      if (step === 'setup') {
        const key = form.get('privateKey')
        if (!field('applicationId') || !(key instanceof File) || key.size === 0) {
          throw new BankError('Escribe el ID de la aplicación y elige el archivo de su clave.')
        }
        await bankReader.setup({
          applicationId: field('applicationId'),
          privateKey: await key.text()
        })
        setStep('open')
      } else if (step === 'open') {
        await bankReader.start(bank)
        setStep('finish')
      } else {
        const since = field('since')
        if (!since || since > localDate()) throw new BankError('Elige desde qué día leer.')
        await bankReader.finish(field('address'), since)
        onClose()
        await onConnected()
      }
    })
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="bank-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="bank-title">{connected ? label : `Conectar ${label}`}</h2>
        <div className="fields">
          {step === 'setup' && (
            <>
              <p className="hint wide">
                Mongo Hub lee tus movimientos a través de Enable Banking, sin poder mover dinero ni ver
                tu contraseña del banco. En el README se explica cómo crear la aplicación gratuita.
              </p>
              <TextField label="ID de la aplicación" name="applicationId" errors={NO_ERRORS} wide />
              <div className="field wide">
                <label htmlFor="privateKey">Clave privada (archivo .pem)</label>
                <input id="privateKey" name="privateKey" type="file" accept=".pem,.key" />
                <p className="hint">
                  Se guarda cifrada en este equipo. Después borra el archivo descargado.
                </p>
              </div>
            </>
          )}
          {step === 'open' && (
            <>
              {status.configured && !connected && (
                <p className="wide">
                  Antes, entra en enablebanking.com y enlaza tu cuenta de {label} en la misma
                  aplicación. Sirve la clave que ya tienes.
                </p>
              )}
              <p className="wide">
                Se abrirá el navegador. Entra en {label} y da permiso para consultar tu cuenta.
                {connected && ' Hazlo también para renovar un permiso que esté a punto de caducar.'}
              </p>
            </>
          )}
          {step === 'finish' && (
            <>
              <p className="wide">
                Al terminar en {label}, el navegador llegará a una página que no carga. Es normal: copia
                su dirección entera y pégala aquí.
              </p>
              <TextField
                label="Dirección de la página"
                name="address"
                placeholder="https://localhost/…"
                errors={NO_ERRORS}
                wide
              />
              <TextField
                label="Leer movimientos desde"
                name="since"
                type="date"
                value={defaultSince()}
                errors={NO_ERRORS}
              />
              <p className="hint wide">
                Suele haber unos 90 días como mucho. Lo que ya tengas apuntado se reconoce por el
                importe y la fecha.
              </p>
            </>
          )}
        </div>
        {failure && (
          <p className="failure" role="alert">
            {failure}
          </p>
        )}
        {confirming ? (
          <footer>
            <p>
              ¿Desconectar {label}? Se {alone ? 'borran el permiso y la clave' : 'borra el permiso'} de
              este equipo. Lo ya apuntado se queda.
            </p>
            <button type="button" autoFocus disabled={busy} onClick={() => setConfirming(false)}>
              Conservar
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await bankReader.disconnect(bank)
                  await onChange()
                  onClose()
                })
              }
            >
              Desconectar
            </button>
          </footer>
        ) : (
          <footer>
            {connected && (
              <button type="button" className="danger-text" onClick={() => setConfirming(true)}>
                Desconectar
              </button>
            )}
            {status.configured && !connected && step === 'open' && (
              <button type="button" onClick={() => setStep('setup')}>
                Cambiar la clave
              </button>
            )}
            <span className="spacer" />
            <button type="button" disabled={busy} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy
                ? 'Un momento…'
                : step === 'setup'
                  ? 'Continuar'
                  : step === 'open'
                    ? `Abrir ${label}`
                    : 'Conectar'}
            </button>
          </footer>
        )}
      </form>
    </dialog>
  )
}
