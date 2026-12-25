import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { LogOut } from 'lucide-react'
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode
} from 'react'
import { supabase } from './supabase'

const SessionContext = createContext<Session | null>(null)
export const useSession = () => useContext(SessionContext)

/** Con Supabase configurado, pide iniciar sesión antes de mostrar la app. */
export function SessionGate({ children }: { children: ReactNode }) {
  // undefined: todavía se está leyendo la sesión guardada.
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null
  if (supabase && !session) return <LoginPage />
  return (
    <SessionContext value={session}>
      {/* Al cambiar de usuario se descarta todo lo cargado por el anterior. */}
      <Fragment key={session?.user.id}>{children}</Fragment>
    </SessionContext>
  )
}

function LoginPage() {
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setFailure('')
    const { error } = await supabase!.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password'))
    })
    setBusy(false)
    if (!error) return
    console.error(error)
    if (isAuthRetryableFetchError(error)) {
      setFailure('No hay conexión con Supabase. Comprueba tu conexión a internet.')
    } else if (error.code === 'invalid_credentials') {
      setFailure('El correo o la contraseña no son correctos.')
    } else {
      setFailure('No se ha podido iniciar sesión. Inténtalo de nuevo.')
    }
  }

  return (
    <main className="login">
      <form onSubmit={(event) => void submit(event)}>
        <h1>Mongo Hub</h1>
        <div className="field">
          <label htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {failure && (
          <p className="field-error" role="alert">
            {failure}
          </p>
        )}
        <button className="primary" disabled={busy}>
          Iniciar sesión
        </button>
      </form>
    </main>
  )
}

export function AccountFooter() {
  const session = useSession()
  if (!session) return null
  return (
    <div className="account">
      <span title={session.user.email}>{session.user.email}</span>
      <button onClick={() => void supabase!.auth.signOut({ scope: 'local' })}>
        <LogOut size={16} aria-hidden /> Cerrar sesión
      </button>
    </div>
  )
}
