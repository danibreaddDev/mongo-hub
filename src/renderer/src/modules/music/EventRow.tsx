import { Link } from 'react-router'
import { EVENT_TYPE_LABELS, type MusicEvent } from '@shared/music'

const monthFormat = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' })

export function EventRow({ event }: { event: MusicEvent }) {
  const start = new Date(event.date)
  const end = new Date(event.endDate ?? event.date)
  return (
    <Link className="event" to={`/musica/eventos/${event.id}`}>
      <time dateTime={event.date}>
        <b>
          {start.getUTCDate()}
          {end > start && `–${end.getUTCDate()}`}
        </b>
        {monthFormat.formatRange(start, end)} {end.getUTCFullYear()}
      </time>
      <span className="event-body">
        <strong>{event.name}</strong>
        {event.artists && <span>{event.artists}</span>}
        <small>
          {[
            EVENT_TYPE_LABELS[event.type],
            event.venue,
            event.city,
            event.rating && `${event.rating}/5`
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
    </Link>
  )
}
