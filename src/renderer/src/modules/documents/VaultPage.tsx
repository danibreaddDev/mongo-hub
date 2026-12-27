import { Eye, EyeOff, Lock, Pencil, Plus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { VaultError, type VaultEntry, type VaultFailure, type VaultStore } from '@shared/vault'
import { matches } from '../music/search'
import { CopyButton } from './CopyButton'
import { copySecret, vault } from './repository'
import { VaultDialog } from './VaultDialog'

/** Tiempo sin tocar nada tras el que se vuelve a pedir la contraseña. */
const IDLE_LIMIT = 5 * 60 * 1000

/** Al salir de la página se descarta lo descifrado: para volver, hay que abrirlo otra vez. */
export function VaultPage() {
  const [store, setStore] = useState<VaultStore | null>(null)
  const lock = useCallback(() => setStore(null), [])

  if (!vault) {
    return (
      <div className="empty">
        <h1>Contraseñas</h1>
        <p>El gestor se abre con la contraseña de tu cuenta, así que necesita Supabase.</p>
      </div>
    )
  }
  return store ? <VaultList store={store} onLock={lock} /> : <UnlockForm onUnlock={setStore} />
}

const FAILURES: Record<VaultFailure, string> = {
  'wrong-password': 'La contraseña no es correcta.',
  'password-changed':
    'La contraseña de tu cuenta ha cambiado. Escribe también la anterior para recuperar lo guardado.',
  'wrong-previous': 'La contraseña anterior no es correcta.'
}

function UnlockForm({ onUnlock }: { onUnlock: (store: VaultStore) => void }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [askPrevious, setAskPrevious] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setFailure('')
    try {
      const previous = String(form.get('previous') ?? '')
      onUnlock(await vault!.unlock(String(form.get('password')), previous || undefined))
    } catch (error) {
      if (error instanceof VaultError) {
        setFailure(FAILURES[error.reason])
        if (error.reason === 'password-changed') setAskPrevious(true)
      } else {
        console.error(error)
        setFailure('No se ha podido abrir. Comprueba tu conexión y que Supabase esté al día.')
      }
      setBusy(false)
    }
  }

  return (
    <form className="unlock" onSubmit={(event) => void submit(event)}>
      <h1>Contraseñas</h1>
      <p className="hint">Escribe la contraseña con la que entras en la app.</p>
      <div className="field">
        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
        />
      </div>
      {askPrevious && (
        <div className="field">
          <label htmlFor="previous">Contraseña anterior</label>
          <input id="previous" name="previous" type="password" autoComplete="off" required />
        </div>
      )}
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Abriendo…' : 'Abrir'}
      </button>
    </form>
  )
}

function VaultList({ store, onLock }: { store: VaultStore; onLock: () => void }) {
  const [entries, setEntries] = useState<VaultEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<VaultEntry | 'new' | null>(null)

  const reload = useCallback(async () => {
    try {
      const list = await store.list()
      setEntries(list.sort((a, b) => a.name.localeCompare(b.name, 'es')))
      setFailed(false)
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [store])
  useEffect(() => void reload(), [reload])

  useEffect(() => {
    let timer = setTimeout(onLock, IDLE_LIMIT)
    const restart = () => {
      clearTimeout(timer)
      timer = setTimeout(onLock, IDLE_LIMIT)
    }
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel']
    for (const name of events) window.addEventListener(name, restart)
    return () => {
      clearTimeout(timer)
      for (const name of events) window.removeEventListener(name, restart)
    }
  }, [onLock])

  const visible = entries?.filter((entry) => matches(query, [entry.name, entry.username, entry.url]))

  return (
    <>
      <header className="page-header">
        <h1>
          Contraseñas {entries && <span className="count">{entries.length}</span>}
        </h1>
        <div className="file-actions">
          <button className="secondary" onClick={onLock}>
            <Lock size={16} aria-hidden /> Bloquear
          </button>
          <button className="primary" onClick={() => setEditing('new')}>
            <Plus size={18} aria-hidden /> Añadir contraseña
          </button>
        </div>
      </header>

      {failed && (
        <p className="field-error" role="alert">
          No se han podido leer tus contraseñas.{' '}
          <button className="link" onClick={() => void reload()}>
            Reintentar
          </button>
        </p>
      )}
      {entries?.length === 0 && (
        <div className="empty">
          <h2>Aún no hay ninguna contraseña</h2>
          <p>Se cifran en este equipo antes de guardarse.</p>
        </div>
      )}
      {visible && entries!.length > 0 && (
        <>
          <div className="toolbar">
            <input
              type="search"
              aria-label="Buscar contraseñas"
              placeholder="Nombre, usuario o web"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {visible.length === 0 ? (
            <p className="no-results">Nada coincide con «{query}».</p>
          ) : (
            <ul className="vault">
              {visible.map((entry) => (
                <VaultRow key={entry.id} entry={entry} onEdit={() => setEditing(entry)} />
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <VaultDialog
          store={store}
          entry={editing === 'new' ? undefined : editing}
          onSaved={reload}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function VaultRow({ entry, onEdit }: { entry: VaultEntry; onEdit: () => void }) {
  const [visible, setVisible] = useState(false)
  return (
    <li>
      <div>
        <strong>{entry.name}</strong>
        <small>{[entry.username, entry.url].filter(Boolean).join(' · ')}</small>
        {entry.notes && <small>{entry.notes}</small>}
        {visible && <code>{entry.password}</code>}
      </div>
      <div className="vault-actions">
        {entry.username && (
          <CopyButton value={entry.username} label={`usuario de ${entry.name}`} text="Usuario" />
        )}
        <CopyButton
          value={entry.password}
          label={`contraseña de ${entry.name}`}
          text="Contraseña"
          copyWith={copySecret}
        />
        <button
          aria-label={`${visible ? 'Ocultar' : 'Ver'} contraseña de ${entry.name}`}
          title={visible ? 'Ocultar' : 'Ver'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
        <button aria-label={`Editar ${entry.name}`} title="Editar" onClick={onEdit}>
          <Pencil size={16} aria-hidden />
        </button>
      </div>
    </li>
  )
}
