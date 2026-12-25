import { EVENT_TYPE_LABELS, type MusicEvent } from '@shared/music'

const monthFormat = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' })

export function EventRow({ event, onOpen }: { event: MusicEvent; onOpen: () => void }) {
  const date = new Date(event.date)
  return (
    <button className="event" onClick={onOpen}>
      <time dateTime={event.date}>
        <b>{date.getUTCDate()}</b>
        {monthFormat.format(date)} {date.getUTCFullYear()}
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
    </button>
  )
}
