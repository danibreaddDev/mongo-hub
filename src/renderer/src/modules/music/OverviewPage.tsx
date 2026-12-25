import { useState } from 'react'
import { Link } from 'react-router'
import { splitEvents } from '@shared/event-dates'
import type { Album } from '@shared/music'
import { AlbumCard } from './AlbumCard'
import { AlbumDialog } from './AlbumDialog'
import { EventRow } from './EventRow'
import { LocalImport } from './LocalImport'
import { useMusic } from './MusicLayout'

export function OverviewPage() {
  const { albums, events } = useMusic()
  const [album, setAlbum] = useState<Album | null>(null)
  const { upcoming, completed } = splitEvents(events)
  const count = (format: Album['format']) => albums.filter((item) => item.format === format).length

  const totals = [
    { path: 'coleccion', label: 'en la colección', value: albums.length },
    { path: 'vinilos', label: 'vinilos', value: count('vinyl') },
    { path: 'cds', label: 'CDs', value: count('cd') },
    { path: 'eventos', label: 'eventos', value: events.length }
  ]

  return (
    <>
      <header className="page-header">
        <h1>Tu música</h1>
      </header>
      <LocalImport />
      <div className="totals">
        {totals.map((total) => (
          <Link key={total.path} to={`../${total.path}`} relative="path">
            <b>{total.value}</b> {total.label}
          </Link>
        ))}
      </div>

      <section>
        <h2>Últimos discos añadidos</h2>
        {albums.length === 0 ? (
          <p className="hint">
            Todavía no hay discos. <Link to="../coleccion" relative="path">Añade el primero</Link>
          </p>
        ) : (
          <div className="albums">
            {albums.slice(0, 5).map((item) => (
              <AlbumCard key={item.id} album={item} onOpen={() => setAlbum(item)} />
            ))}
          </div>
        )}
      </section>

      {upcoming.length > 0 && (
        <section>
          <h2>Próximos eventos</h2>
          <div className="events">
            {upcoming.slice(0, 4).map((item) => (
              <EventRow key={item.id} event={item} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>Últimos eventos</h2>
        {completed.length === 0 ? (
          <p className="hint">
            Todavía no hay eventos completados.{' '}
            <Link to="../eventos" relative="path">Ver eventos</Link>
          </p>
        ) : (
          <div className="events">
            {completed.slice(0, 4).map((item) => (
              <EventRow key={item.id} event={item} />
            ))}
          </div>
        )}
      </section>

      {album && <AlbumDialog album={album} onClose={() => setAlbum(null)} />}
    </>
  )
}
