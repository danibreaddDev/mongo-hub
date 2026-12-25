import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { Album, Format } from '@shared/music'
import { AlbumCard } from './AlbumCard'
import { AlbumDialog } from './AlbumDialog'
import { useMusic } from './MusicLayout'
import { matches } from './search'

const byText = new Intl.Collator('es', { sensitivity: 'base', numeric: true }).compare

const SORTS = {
  recent: { label: 'Añadidos hace poco', compare: () => 0 }, // ya llegan en este orden
  artist: {
    label: 'Artista',
    compare: (a: Album, b: Album) => byText(a.artist, b.artist) || (a.year ?? 0) - (b.year ?? 0)
  },
  title: { label: 'Título', compare: (a: Album, b: Album) => byText(a.title, b.title) },
  year: { label: 'Año', compare: (a: Album, b: Album) => (b.year ?? 0) - (a.year ?? 0) }
}

interface AlbumsPageProps {
  title: string
  noun: string
  format?: Format
}

export function AlbumsPage({ title, noun, format }: AlbumsPageProps) {
  const { albums } = useMusic()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<keyof typeof SORTS>('recent')
  const [editing, setEditing] = useState<Album | 'new' | null>(null)

  const owned = format ? albums.filter((album) => album.format === format) : albums
  const visible = owned
    .filter((album) =>
      matches(query, [
        album.title,
        album.artist,
        album.genre,
        album.year,
        ...album.songs.map((song) => song.title)
      ])
    )
    .sort(SORTS[sort].compare)

  return (
    <>
      <header className="page-header">
        <h1>
          {title} <span className="count">{owned.length}</span>
        </h1>
        <button className="primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden /> Añadir {noun}
        </button>
      </header>

      {owned.length === 0 ? (
        <div className="empty">
          <h2>Aún no hay ningún {noun}</h2>
          <p>Empieza por el que tengas más a mano: basta con el título y el artista.</p>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <input
              type="search"
              aria-label="Buscar discos"
              placeholder="Título, artista, canción, género o año"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <label>
              Ordenar por
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as keyof typeof SORTS)}
              >
                {Object.entries(SORTS).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {visible.length === 0 ? (
            <p className="no-results">Nada coincide con «{query}».</p>
          ) : (
            <div className="albums">
              {visible.map((album) => (
                <AlbumCard key={album.id} album={album} onOpen={() => setEditing(album)} />
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <AlbumDialog
          album={editing === 'new' ? undefined : editing}
          defaultFormat={format}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
