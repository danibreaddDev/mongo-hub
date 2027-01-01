import { CircleCheckBig } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { localDate } from '@shared/event-dates'
import type { Notice, NoticeLevel } from '@shared/notices'
import type { HubModule } from '..'

const LEVELS: [NoticeLevel, string][] = [
  ['now', 'Para hoy'],
  ['soon', 'Pronto'],
  ['pending', 'Pendiente']
]

interface Reading {
  /** Sin definir hasta la primera lectura. */
  notices?: Notice[]
  failed: boolean
}

/** Lee los avisos de cada módulo por separado: si uno falla o tarda, se ven los demás. */
function useNotices(sections: HubModule[]) {
  const [readings, setReadings] = useState<Record<string, Reading>>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const cleanups = sections.map(({ path, notices }) => {
      if (!notices) return () => {}
      let latest = 0
      const read = async () => {
        const turn = ++latest
        try {
          const next = await notices.load()
          if (turn === latest) {
            setReadings((all) => ({ ...all, [path]: { notices: next, failed: false } }))
          }
        } catch (error) {
          console.error(error)
          // Lo que ya se sabía sigue a la vista.
          if (turn === latest) {
            setReadings((all) => ({ ...all, [path]: { ...all[path], failed: true } }))
          }
        }
      }
      const refresh = () => void read()
      refresh()
      // Al volver a la ventana puede ser otro día, o haber cambios de otro equipo.
      const events = ['focus', ...(notices.event ? [notices.event] : [])]
      events.forEach((name) => window.addEventListener(name, refresh))
      return () => {
        latest = -1
        events.forEach((name) => window.removeEventListener(name, refresh))
      }
    })
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [sections, attempt])

  return { readings, retry: () => setAttempt((count) => count + 1) }
}

const list = new Intl.ListFormat('es', { type: 'conjunction' })

/** «Tienes 3 avisos para hoy, 2 que se acercan y 1 pendiente.» */
function summaryText(count: (level: NoticeLevel) => number): string {
  const [now, soon, pending] = LEVELS.map(([level]) => count(level)) as [number, number, number]
  const parts = [
    now > 0 && `${now} para hoy`,
    soon > 0 && `${soon} que se ${soon === 1 ? 'acerca' : 'acercan'}`,
    pending > 0 && `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}`
  ].filter((part) => part !== false)
  return `Tienes ${list.format(parts)}.`
}

/** Lo que hay que atender en todos los módulos, lo más urgente primero. */
export function HomePage({ sections }: { sections: HubModule[] }) {
  const { readings, retry } = useNotices(sections)
  const sources = sections.filter(({ notices }) => notices)
  const failed = sources.filter(({ path }) => readings[path]?.failed)
  const loading = sources.some(({ path }) => !readings[path])
  const all = sources.flatMap((section) =>
    (readings[section.path]?.notices ?? []).map((notice) => ({ notice, section }))
  )
  const quiet = all.length === 0 && !loading && failed.length === 0

  return (
    <div className="home">
      <header className="home-hero">
        <Today />
        <div className="home-summary">
          <h1>{quiet ? 'Todo al día' : 'Inicio'}</h1>
          <p aria-live="polite">
            {all.length > 0
              ? summaryText((level) => all.filter(({ notice }) => notice.level === level).length)
              : loading
                ? 'Comprobando tus avisos…'
                : quiet
                  ? 'No tienes nada que atender.'
                  : 'No hay avisos en lo que se ha podido leer.'}
          </p>
        </div>
        <ul className="home-modules">
          {sources.map((section) => (
            <li key={section.path}>
              <ModuleStatus section={section} reading={readings[section.path]} />
            </li>
          ))}
        </ul>
      </header>

      {failed.length > 0 && (
        <div className="notice" role="alert">
          <p>
            No se han podido leer todos los avisos de {list.format(failed.map(({ name }) => name))}.
          </p>
          <button className="primary" onClick={retry}>
            Reintentar
          </button>
        </div>
      )}

      {LEVELS.map(([level, title]) => {
        const own = all.filter(({ notice }) => notice.level === level)
        if (own.length === 0) return null
        return (
          <section key={level} className={`home-level ${level}`}>
            <h2>
              {title} <span className="count">{own.length}</span>
            </h2>
            <ul>
              {own.map(({ notice, section }) => (
                <li key={notice.to + notice.title}>
                  <NoticeCard notice={notice} section={section} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      {quiet && (
        <div className="home-quiet">
          <CircleCheckBig size={44} strokeWidth={1.5} aria-hidden />
          <p>Aquí saldrá lo que tengas que atender en cualquier módulo.</p>
        </div>
      )}
    </div>
  )
}

/** La fecha de hoy, como en una hoja de calendario. */
function Today() {
  const now = new Date()
  const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleDateString('es', options)
  return (
    <time className="home-date" dateTime={localDate(now)}>
      <span>{part({ weekday: 'long' })}</span>
      <b>{now.getDate()}</b>
      <span>{part({ month: 'long' })}</span>
    </time>
  )
}

function ModuleStatus({ section, reading }: { section: HubModule; reading?: Reading }) {
  const count = reading?.notices?.length ?? 0
  const urgent = reading?.notices?.some(({ level }) => level === 'now')
  const status = !reading
    ? 'Comprobando…'
    : reading.failed
      ? 'Sin leer'
      : count === 0
        ? 'Al día'
        : count === 1
          ? '1 aviso'
          : `${count} avisos`
  return (
    <Link
      to={`/${section.path}/${section.pages[0]!.path}`}
      className={urgent ? 'urgent' : count > 0 ? 'busy' : undefined}
    >
      <strong>{section.name}</strong>
      <small>{status}</small>
    </Link>
  )
}

function NoticeCard({ notice, section }: { notice: Notice; section: HubModule }) {
  const page = section.pages.find(({ path }) => notice.to.startsWith(`/${section.path}/${path}`))
  const Icon = (page ?? section.pages[0]!).icon
  const { title, figure, detail, progress, to } = notice
  return (
    <Link to={to} className="home-card">
      <span className="home-card-top">
        <i>
          <Icon size={20} aria-hidden />
        </i>
        <span>{title}</span>
      </span>
      <strong>{figure}</strong>
      {detail && <small>{detail}</small>}
      {progress && (
        <span className="home-track" aria-hidden>
          <span style={{ width: `${progress.done * 100}%` }} />
          {!!progress.planned && (
            <span className="planned" style={{ width: `${progress.planned * 100}%` }} />
          )}
        </span>
      )}
    </Link>
  )
}
