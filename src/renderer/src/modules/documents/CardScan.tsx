import type { DocumentSlot } from '@shared/documents'
import { useDocuments } from './DocumentsLayout'
import { FileActions } from './FileActions'

/** Las dos caras de una tarjeta, como en una hoja escaneada. */
export function CardScan({
  name,
  front,
  back
}: {
  name: string
  front: DocumentSlot
  back: DocumentSlot
}) {
  return (
    <div className="scan">
      <Side slot={front} title="Frontal" name={name} />
      <Side slot={back} title="Reverso" name={name} />
    </div>
  )
}

function Side({ slot, title, name }: { slot: DocumentSlot; title: string; name: string }) {
  const file = useDocuments().files[slot]
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <div className={file ? 'scan-card' : 'scan-card missing'}>
        {file ? <img src={file.url} alt={`${title} del ${name}`} /> : <span>Sin imagen</span>}
      </div>
      <FileActions slot={slot} label={`${title.toLowerCase()} del ${name}`} />
    </figure>
  )
}
