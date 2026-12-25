import { ArrowLeft, Pencil, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { EVENT_TYPE_LABELS, type EventFolder, type MediaItem, type MusicEvent } from '@shared/music'
import { EventDialog } from './EventDialog'
import { MediaGallery } from './MediaGallery'
import { useMusic } from './MusicLayout'
import { PhoneImport } from './PhoneImport'
import { eventMedia, readEventFolder } from './repository'
import { startUpload, useUpload, type UploadStatus } from './uploads'

const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })

export function EventPage() {
  const { id } = useParams()
  const event = useMusic().events.find((item) => item.id === id)
  if (!event) return <Navigate to="/musica/eventos" replace />
  return <EventDetail key={event.id} event={event} />
}

function EventDetail({ event }: { event: MusicEvent }) {
  const [editing, setEditing] = useState(false)
  const upload = useUpload(event.id)

  return (
    <>
      <Link className="back" to="/musica/eventos">
        <ArrowLeft size={16} aria-hidden /> Eventos
      </Link>
      <header className="page-header">
        <h1>{event.name}</h1>
        <button className="secondary" disabled={upload?.running} onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden /> Editar
        </button>
      </header>
      <div className="event-details">
        <p>
          {[
            EVENT_TYPE_LABELS[event.type],
            dateFormat.formatRange(new Date(event.date), new Date(event.endDate ?? event.date)),
            event.venue,
            event.city,
            event.rating && `${event.rating}/5`
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {event.artists && <p>{event.artists}</p>}
        {event.notes && <p className="notes">{event.notes}</p>}
      </div>

      {eventMedia && <UploadedMedia eventId={event.id} upload={upload} />}
      <LocalMedia event={event} />

      {editing && <EventDialog event={event} onClose={() => setEditing(false)} />}
    </>
  )
}

function UploadedMedia({ eventId, upload }: { eventId: string; upload?: UploadStatus }) {
  const [items, setItems] = useState<MediaItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const uploaded = upload?.uploaded ?? 0

  const load = useCallback(async () => {
    try {
      setItems(await eventMedia!.list(eventId))
      setFailed(false)
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [eventId])

  // Se vuelve a leer con cada archivo que termina de subirse.
  useEffect(() => void load(), [load, uploaded])

  return (
    <section>
      <div className="section-header">
        <h2>
          En la nube {items && <span className="count">{items.length}</span>}
        </h2>
        <button
          className="primary"
          disabled={upload?.running}
          onClick={() => picker.current!.click()}
        >
          <Upload size={18} aria-hidden /> Subir fotos y vídeos
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/*,.heic,.heif,video/*,.mkv"
          multiple
          hidden
          onChange={(change) => {
            startUpload(eventId, [...change.target.files!])
            change.target.value = ''
          }}
        />
      </div>
      {upload && <UploadSummary upload={upload} />}
      {failed ? (
        <p className="hint" role="alert">
          No se han podido leer los archivos subidos.{' '}
          <button className="link" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      ) : items?.length === 0 ? (
        <p className="hint">Aún no has subido nada. Se comprime antes de subirlo.</p>
      ) : (
        items && (
          <MediaGallery
            items={items}
            onRemove={async (item) => {
              await eventMedia!.remove(eventId, item)
              await load()
            }}
          />
        )
      )}
    </section>
  )
}

function UploadSummary({ upload }: { upload: UploadStatus }) {
  const { running, total, done, progress, uploaded, repeated, failures } = upload
  return (
    <div className="upload" role="status">
      {running ? (
        <>
          <p>
            Comprimiendo y subiendo {done + 1} de {total}. No cierres la app.
          </p>
          <progress aria-label="Avance de la subida" value={done + progress} max={total} />
        </>
      ) : (
        <p>
          {uploaded === 1 ? '1 archivo subido.' : `${uploaded} archivos subidos.`}
          {repeated > 0 && ` ${repeated} ya ${repeated === 1 ? 'estaba' : 'estaban'}.`}
        </p>
      )}
      {failures.length > 0 && (
        <ul className="field-error">
          {failures.map((failure, index) => (
            <li key={index}>
              {failure.name}: {failure.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function LocalMedia({ event }: { event: MusicEvent }) {
  const { name, date } = event
  const [folder, setFolder] = useState<EventFolder | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      setFolder(await readEventFolder(name, date))
      setFailed(false)
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [name, date])

  useEffect(() => {
    void load()
    // Al volver del explorador de archivos puede haber fotos nuevas.
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  return (
    <section>
      <div className="section-header">
        <h2>
          En este PC {folder && <span className="count">{folder.items.length}</span>}
        </h2>
        <PhoneImport event={event} onFinish={() => void load()} />
      </div>
      {failed ? (
        <p className="hint" role="alert">
          No se ha podido leer la carpeta de este evento.
        </p>
      ) : (
        folder && <LocalFolder folder={folder} />
      )}
    </section>
  )
}

function LocalFolder({ folder }: { folder: EventFolder }) {
  return (
    <>
      {folder.items.length > 0 ? (
        <MediaGallery items={folder.items} />
      ) : (
        <p className="hint">
          {folder.exists
            ? 'No hay fotos ni vídeos en'
            : 'Conecta el móvil por USB para añadirlos, o guárdalos en'}{' '}
          <code>{folder.path}</code>
        </p>
      )}
      {folder.unsupported > 0 && (
        <p className="hint">
          {folder.unsupported === 1
            ? 'Hay 1 archivo más en un formato que no se puede mostrar.'
            : `Hay ${folder.unsupported} archivos más en formatos que no se pueden mostrar.`}
        </p>
      )}
    </>
  )
}
