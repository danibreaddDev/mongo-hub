import { useState } from 'react'
import type { FileSlot } from '@shared/documents'
import { Viewer } from '../music/MediaGallery'
import { useDocuments } from './DocumentsLayout'
import { FileActions } from './FileActions'

interface CardScanProps {
  name: string
  front: FileSlot
  back: FileSlot
  /** Las caras que no tienen imagen no salen. */
  optional?: boolean
}

/** Las dos caras de una tarjeta. Al pulsar una se ve en grande. */
export function CardScan({ name, front, back, optional = false }: CardScanProps) {
  const { files } = useDocuments()
  const [open, setOpen] = useState<FileSlot | null>(null)
  const sides = [
    { slot: front, title: 'Frontal' },
    { slot: back, title: 'Reverso' }
  ]
  const images = sides.flatMap(({ slot, title }) => {
    const file = files[slot]
    return file ? [{ slot, title, url: file.url }] : []
  })
  const index = images.findIndex(({ slot }) => slot === open)

  return (
    <div className="scan">
      {sides.map(({ slot, title }) => {
        const file = files[slot]
        if (!file && optional) return null
        const label = `${title.toLowerCase()} del ${name}`
        return (
          <figure key={slot}>
            {file ? (
              <button
                className="scan-card"
                title="Ver en grande"
                aria-label={`Ver en grande el ${label}`}
                onClick={() => setOpen(slot)}
              >
                <img src={file.url} alt="" />
              </button>
            ) : (
              <div className="scan-card missing">Sin imagen</div>
            )}
            <figcaption>
              {title}
              <FileActions slot={slot} label={label} compact />
            </figcaption>
          </figure>
        )
      })}
      {index >= 0 && (
        <Viewer
          items={images.map(({ slot, url }) => ({
            id: slot,
            kind: 'image',
            url,
            thumbnailUrl: url
          }))}
          index={index}
          action={
            <span>
              {name} · {images[index]!.title}
            </span>
          }
          onMove={(next) => setOpen(images[next]!.slot)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
