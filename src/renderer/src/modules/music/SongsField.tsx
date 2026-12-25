import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Song } from '@shared/music'

interface Row extends Song {
  key: number
}

/** Top de canciones: la posición en la lista es el puesto. Se envía como JSON en el formulario. */
export function SongsField({ value, error }: { value: Song[]; error?: string }) {
  const nextKey = useRef(value.length)
  const [rows, setRows] = useState<Row[]>(() => value.map((song, key) => ({ ...song, key })))

  const songs = rows
    .filter((row) => row.title.trim())
    .map(({ title, rating }) => ({ title, rating }))

  const change = (key: number, changes: Partial<Song>) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)))

  const addAfter = (index: number) =>
    setRows(rows.toSpliced(index + 1, 0, { key: nextKey.current++, title: '', rating: null }))

  const move = (from: number, to: number) => {
    const row = rows[from]!
    setRows(rows.toSpliced(from, 1).toSpliced(to, 0, row))
  }

  return (
    <fieldset className="songs wide">
      <legend>Top de canciones</legend>
      <input type="hidden" name="songs" value={JSON.stringify(songs)} />
      {rows.length > 0 && (
        <ol>
          {rows.map((row, index) => {
            const name = row.title.trim() || `canción ${index + 1}`
            return (
              <li key={row.key}>
                <span className="rank" aria-hidden>
                  {index + 1}
                </span>
                <input
                  aria-label={`Título de la canción ${index + 1}`}
                  value={row.title}
                  maxLength={200}
                  autoComplete="off"
                  autoFocus={row.key >= value.length}
                  onChange={(event) => change(row.key, { title: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                    event.preventDefault() // Intro añade otra canción en vez de guardar el disco.
                    if (row.title.trim()) addAfter(index)
                  }}
                />
                <select
                  aria-label={`Valoración de ${name}`}
                  value={row.rating ?? ''}
                  onChange={(event) =>
                    change(row.key, { rating: event.target.value ? Number(event.target.value) : null })
                  }
                >
                  <option value="">Sin valorar</option>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <option key={rating} value={rating}>
                      {rating} de 5
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={`Subir ${name}`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Bajar ${name}`}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Quitar ${name}`}
                  onClick={() => setRows(rows.filter((other) => other.key !== row.key))}
                >
                  <X size={16} aria-hidden />
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <div className="songs-actions">
        <button type="button" onClick={() => addAfter(rows.length - 1)}>
          <Plus size={16} aria-hidden /> Añadir canción
        </button>
        {songs.filter((song) => song.rating).length > 1 && (
          <button
            type="button"
            onClick={() => setRows(rows.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0)))}
          >
            Ordenar por valoración
          </button>
        )}
      </div>
      {error && <p className="field-error">{error}</p>}
    </fieldset>
  )
}
