import { Plus } from 'lucide-react'
import { useState } from 'react'
import { splitEvents } from '@shared/event-dates'
import { EventDialog } from './EventDialog'
import { EventRow } from './EventRow'
import { useMusic } from './MusicLayout'
import { matches } from './search'

export function EventsPage() {
  const { events } = useMusic()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  const visible = events.filter((event) =>
    matches(query, [event.name, event.artists, event.venue, event.city, event.date])
  )
  const { upcoming, completed } = splitEvents(visible)
  const years = [...new Set(completed.map((event) => event.date.slice(0, 4)))]

  return (
    <>
      <header className="page-header">
        <h1>
          Eventos <span className="count">{events.length}</span>
        </h1>
        <button className="primary" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> Añadir evento
        </button>
      </header>

      {events.length === 0 ? (
        <div className="empty">
          <h2>Aún no hay ningún evento</h2>
          <p>Apunta los conciertos, festivales y sesiones a los que has ido o piensas ir.</p>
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
          {upcoming.length > 0 && (
            <section className="event-group">
              <h2>
                Próximos <span className="count">{upcoming.length}</span>
              </h2>
              <div className="events">
                {upcoming.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}
          {completed.length > 0 && (
            <section className="event-group">
              <h2>
                Completados <span className="count">{completed.length}</span>
              </h2>
              {years.map((year) => (
                <section key={year} className="year">
                  <h3>{year}</h3>
                  <div className="events">
                    {completed
                      .filter((event) => event.date.startsWith(year))
                      .map((event) => (
                        <EventRow key={event.id} event={event} />
                      ))}
                  </div>
                </section>
              ))}
            </section>
          )}
        </>
      )}

      {adding && <EventDialog onClose={() => setAdding(false)} />}
    </>
  )
}
