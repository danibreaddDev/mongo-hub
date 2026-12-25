import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { MusicEvent } from '@shared/music'
import { EventDialog } from './EventDialog'
import { EventRow } from './EventRow'
import { useMusic } from './MusicLayout'
import { matches } from './search'

export function EventsPage() {
  const { events } = useMusic()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<MusicEvent | 'new' | null>(null)

  const visible = events.filter((event) =>
    matches(query, [event.name, event.artists, event.venue, event.city, event.date])
  )
  const years = [...new Set(visible.map((event) => event.date.slice(0, 4)))]

  return (
    <>
      <header className="page-header">
        <h1>
          Eventos <span className="count">{events.length}</span>
        </h1>
        <button className="primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden /> Añadir evento
        </button>
      </header>

      {events.length === 0 ? (
        <div className="empty">
          <h2>Aún no hay ningún evento</h2>
          <p>Apunta los conciertos, festivales y sesiones a los que has ido.</p>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <input
              type="search"
              aria-label="Buscar eventos"
              placeholder="Nombre, artista, recinto, ciudad o año"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {visible.length === 0 && <p className="no-results">Nada coincide con «{query}».</p>}
          {years.map((year) => (
            <section key={year} className="year">
              <h2>{year}</h2>
              <div className="events">
                {visible
                  .filter((event) => event.date.startsWith(year))
                  .map((event) => (
                    <EventRow key={event.id} event={event} onOpen={() => setEditing(event)} />
                  ))}
              </div>
            </section>
          ))}
        </>
      )}

      {editing && (
        <EventDialog
          event={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
