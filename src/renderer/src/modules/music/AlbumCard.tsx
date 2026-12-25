import { useState } from 'react'
import { FORMAT_LABELS, type Album } from '@shared/music'

const SLEEVE_COLORS = 6

/** Mismo disco, mismo color: se deriva del artista y el título. */
const sleeveOf = (album: Album): number => {
  let hash = 0
  for (const char of album.artist + album.title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return hash % SLEEVE_COLORS
}

export function AlbumCard({ album, onOpen }: { album: Album; onOpen: () => void }) {
  const [brokenCover, setBrokenCover] = useState<string | null>(null)
  const cover = album.coverUrl !== brokenCover ? album.coverUrl : null

  return (
    <button className={`album ${album.format}`} onClick={onOpen}>
      <span className="album-art">
        <span className="media" aria-hidden />
        <span className={`sleeve sleeve-${sleeveOf(album)}`} aria-hidden>
          {cover ? (
            <img src={cover} alt="" loading="lazy" onError={() => setBrokenCover(cover)} />
          ) : (
            <span>{album.title}</span>
          )}
        </span>
      </span>
      <strong>{album.title}</strong>
      <span className="album-artist">{album.artist}</span>
      <small>
        {[FORMAT_LABELS[album.format], album.year, album.rating && `${album.rating}/5`]
          .filter(Boolean)
          .join(' · ')}
      </small>
    </button>
  )
}
