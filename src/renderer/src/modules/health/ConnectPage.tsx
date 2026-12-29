import { useState, type FormEvent } from 'react'
import { TextField } from '../../components/Field'
import { errorMessage } from './HealthLayout'
import { healthRepository } from './repository'

const NO_ERRORS = {}
const SHEET_KEY = 'health-sheet-url'

/** El último enlace usado o, la primera vez, el de .env. */
const savedSheetUrl = (): string =>
  localStorage.getItem(SHEET_KEY) ?? import.meta.env.VITE_HEALTH_SHEET_URL ?? ''

/** Conexión con la hoja de Google. El permiso se da en el navegador. */
export function ConnectPage({
  expired,
  onChange
}: {
  expired: boolean
  onChange: () => Promise<void>
}) {
  const [editing, setEditing] = useState(!expired)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const connection = {
      sheetUrl: field('sheetUrl'),
      clientId: field('clientId'),
      clientSecret: field('clientSecret')
    }
    if (editing && Object.values(connection).includes('')) {
      setFailure('Rellena los tres datos.')
      return
    }
    if (editing) localStorage.setItem(SHEET_KEY, connection.sheetUrl)
    setBusy(true)
    setFailure('')
    try {
      await healthRepository.connect(editing ? connection : undefined)
      await onChange()
    } catch (error) {
      console.error(error)
      setFailure(errorMessage(error))
    }
    setBusy(false)
  }

  return (
    <form className="connect" onSubmit={(event) => void submit(event)}>
      <h1>{expired ? 'Vuelve a conectar tu hoja' : 'Conecta tu hoja de entrenamiento'}</h1>
      <p className="hint">
        {expired
          ? 'Google ya no acepta el permiso anterior. Tus datos siguen en la hoja.'
          : 'La app lee la hoja de tu entrenador y escribe solo en las celdas que rellenas tú. En el README se explica cómo crear el acceso de Google.'}
      </p>
      {editing && (
        <>
          <TextField
            label="Enlace de la hoja"
            name="sheetUrl"
            type="url"
            value={savedSheetUrl()}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            errors={NO_ERRORS}
          />
          <TextField label="ID de cliente de Google" name="clientId" errors={NO_ERRORS} />
          <TextField
            label="Secreto de cliente"
            name="clientSecret"
            type="password"
            errors={NO_ERRORS}
          />
        </>
      )}
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Da permiso en el navegador…' : 'Conectar con Google'}
      </button>
      {!editing && (
        <button type="button" className="link" disabled={busy} onClick={() => setEditing(true)}>
          Cambiar los datos de la conexión
        </button>
      )}
    </form>
  )
}
