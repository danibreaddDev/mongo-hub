import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import type { CoverResult } from '@shared/music'
import { searchCovers } from './repository'

/** Dirección de la portada, escrita a mano o elegida entre las de MusicBrainz. */
export function CoverField({ value, error }: { value?: string | null; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(value ?? '')
  const [results, setResults] = useState<CoverResult[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const search = async () => {
    const form = new FormData(input.current!.form!)
    const title = String(form.get('title')).trim()
    const artist = String(form.get('artist')).trim()
    setResults(null)
    if (!title || !artist) {
      setMessage('Escribe antes el título y el artista.')
      return
    }
    setBusy(true)
    setMessage('Buscando portadas… Puede tardar unos segundos.')
    try {
      setResults(await searchCovers(title, artist))
      setMessage('')
    } catch (failure) {
      console.error(failure)
      setMessage('MusicBrainz no responde. Comprueba tu conexión o inténtalo en un momento.')
    }
    setBusy(false)
  }

  const discard = (id: string) =>
    setResults((current) => current?.filter((result) => result.id !== id) ?? null)

  return (
    <div className="field wide">
      <label htmlFor="coverUrl">Portada</label>
      <div className="cover-row">
        <input
          ref={input}
          id="coverUrl"
          name="coverUrl"
          type="url"
          placeholder="Búscala o pega una dirección https://…"
          autoComplete="off"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'coverUrl-error' : undefined}
        />
        <button type="button" disabled={busy} onClick={() => void search()}>
          <Search size={16} aria-hidden /> Buscar portada
        </button>
      </div>
      {error && (
        <p className="field-error" id="coverUrl-error">
          {error}
        </p>
      )}
      <p className="hint" role="status">
        {results?.length === 0
          ? 'No hay portadas para este disco. Revisa el título y el artista, o pega una dirección.'
          : message}
      </p>
      {results && results.length > 0 && (
        <ul className="covers">
          {results.map((result) => (
            <li key={result.id}>
              <button
                type="button"
                aria-pressed={url === result.coverUrl}
                onClick={() => setUrl(result.coverUrl)}
              >
                {/* Si el disco no tiene imagen, se quita de la lista. */}
                <img src={result.thumbnailUrl} alt="" onError={() => discard(result.id)} />
                <strong>{result.title}</strong>
                <small>{[result.artist, result.year].filter(Boolean).join(' · ')}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
