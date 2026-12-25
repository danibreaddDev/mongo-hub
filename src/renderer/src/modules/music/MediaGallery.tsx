import { ChevronLeft, ChevronRight, ImageOff, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { MediaItem } from '@shared/music'
import { VideoThumbnail } from './VideoThumbnail'

const KIND_LABELS = { image: 'Foto', video: 'Vídeo' }

interface MediaGalleryProps {
  items: MediaItem[]
  /** Sin él, los archivos solo se pueden ver. */
  onRemove?: (item: MediaItem) => Promise<void>
}

export function MediaGallery({ items, onRemove }: MediaGalleryProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const index = items.findIndex((item) => item.id === openId)

  return (
    <>
      <ul className="gallery">
        {items.map((item, position) => (
          <li key={item.id}>
            <button
              aria-label={`Abrir ${KIND_LABELS[item.kind].toLowerCase()} ${position + 1}`}
              onClick={() => setOpenId(item.id)}
            >
              <Thumbnail key={item.thumbnailUrl} url={item.thumbnailUrl} />
              {item.kind === 'video' && (
                <span className="play">
                  <Play size={18} aria-hidden />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {index >= 0 && (
        <Viewer
          items={items}
          index={index}
          onMove={(next) => setOpenId(items[next]!.id)}
          onClose={() => setOpenId(null)}
          onRemove={onRemove}
        />
      )}
    </>
  )
}

interface ThumbnailProps {
  url: string
  /** Se muestra si no hay miniatura. */
  name?: string
  /** Vídeo del que sacar la imagen si no hay miniatura. */
  videoUrl?: string
}

export function Thumbnail({ url, name, videoUrl }: ThumbnailProps) {
  const [failed, setFailed] = useState(!url)
  const [videoFailed, setVideoFailed] = useState(!videoUrl)
  if (failed && !videoFailed) {
    return <VideoThumbnail url={videoUrl!} onError={() => setVideoFailed(true)} />
  }
  if (failed) {
    return (
      <span className="no-preview">
        <ImageOff size={22} aria-hidden />
        {name}
      </span>
    )
  }
  return <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
}

interface ViewerProps extends MediaGalleryProps {
  /** Botón propio de quien lo abre, para el archivo que se está viendo. */
  action?: ReactNode
  index: number
  onMove: (index: number) => void
  onClose: () => void
}

export function Viewer({ items, index, action, onMove, onClose, onRemove }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const item = items[index]!

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const move = (step: number) => {
    const next = index + step
    if (busy || next < 0 || next >= items.length) return
    setConfirming(false)
    setFailure('')
    onMove(next)
  }

  const remove = async () => {
    setBusy(true)
    setFailure('')
    try {
      await onRemove!(item)
      onClose()
    } catch (error) {
      console.error(error)
      setFailure('No se ha podido eliminar. Inténtalo de nuevo.')
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label={`${KIND_LABELS[item.kind]} ${index + 1} de ${items.length}`}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onKeyDown={(event) => {
        // En un vídeo, las flechas avanzan y retroceden la reproducción.
        if (event.target instanceof HTMLVideoElement) return
        if (event.key === 'ArrowLeft') move(-1)
        if (event.key === 'ArrowRight') move(1)
      }}
    >
      <Media key={item.url} item={item} />
      <footer>
        <button type="button" aria-label="Anterior" disabled={index === 0} onClick={() => move(-1)}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <span>
          {index + 1} de {items.length}
        </span>
        <button
          type="button"
          aria-label="Siguiente"
          disabled={index === items.length - 1}
          onClick={() => move(1)}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
        <span className="spacer" role={failure ? 'alert' : undefined}>
          {failure || (confirming && '¿Eliminar de la nube? No se puede deshacer.')}
        </span>
        {action}
        {confirming ? (
          <>
            <button type="button" autoFocus disabled={busy} onClick={() => setConfirming(false)}>
              Conservar
            </button>
            <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>
              Eliminar
            </button>
          </>
        ) : (
          onRemove && (
            <button type="button" className="danger-text" onClick={() => setConfirming(true)}>
              <Trash2 size={16} aria-hidden /> Eliminar
            </button>
          )
        )}
        <button type="button" aria-label="Cerrar" disabled={busy} onClick={onClose}>
          <X size={18} aria-hidden />
        </button>
      </footer>
    </dialog>
  )
}

function Media({ item }: { item: MediaItem }) {
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const onError = () => setFailed(true)
  return (
    <div className="viewer-media">
      {failed ? (
        <p>No se puede mostrar este archivo. Puede que lo hayas movido o que su formato no sea compatible.</p>
      ) : item.kind === 'video' ? (
        <video src={item.url} controls autoPlay onError={onError} />
      ) : (
        <>
          {/* Las fotos HEIC tardan unos segundos en abrirse. */}
          {!ready && <p role="status">Abriendo…</p>}
          <img src={item.url} alt="" hidden={!ready} onLoad={() => setReady(true)} onError={onError} />
        </>
      )}
    </div>
  )
}
