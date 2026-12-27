import { useRef, useState } from 'react'
import {
  CARD_SIDES,
  recordKey,
  recordSchema,
  recordSlot,
  type CardSide,
  type PersonalRecord
} from '@shared/documents'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, TextField } from '../../components/Field'
import { useDocuments } from './DocumentsLayout'
import { ImageField } from './ImageField'
import { documentFiles, documentsRepository } from './repository'

const SIDE_LABELS: Record<CardSide, string> = { front: 'Frontal', back: 'Reverso' }

export function RecordDialog({
  record,
  onClose
}: {
  record?: PersonalRecord
  onClose: () => void
}) {
  const { records, files, reload } = useDocuments()
  /** Imagen nueva de cada cara, o null para quitar la que hay. Se aplica al guardar. */
  const [images, setImages] = useState<Partial<Record<CardSide, File | null>>>({})
  /** Nombre con el que se abrió: las imágenes guardadas van con él. */
  const [originalName] = useState(record?.name)
  /** Si falla una imagen, al reintentar no se crea el dato otra vez. */
  const savedId = useRef(record?.id)

  const saveImages = async (name: string) => {
    for (const side of CARD_SIDES) {
      const slot = recordSlot(name, side)
      const previous = originalName && recordSlot(originalName, side)
      if (previous && previous !== slot) await documentFiles.rename(previous, slot)
      const image = images[side]
      if (image) await documentFiles.save(slot, image.name, await image.arrayBuffer())
      else if (image === null) await documentFiles.remove(slot)
    }
  }

  return (
    <EntityDialog
      title={record ? 'Editar dato' : 'Añadir dato'}
      schema={recordSchema.refine(
        ({ name }) =>
          !records.some(
            (other) => other.id !== savedId.current && recordKey(other.name) === recordKey(name)
          ),
        { path: ['name'], message: 'Ya hay otro dato con ese nombre' }
      )}
      removeLabel={record?.name}
      removeNote="Sus imágenes van a la papelera."
      onSave={async (input) => {
        try {
          if (savedId.current) await documentsRepository.records.update(savedId.current, input)
          else savedId.current = (await documentsRepository.records.create(input)).id
          await saveImages(input.name)
        } finally {
          await reload()
        }
      }}
      onRemove={
        record &&
        (async () => {
          await documentsRepository.records.remove(record.id)
          try {
            for (const side of CARD_SIDES) await documentFiles.remove(recordSlot(record.name, side))
          } finally {
            await reload()
          }
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Qué es"
            name="name"
            placeholder="Carnet de conducir"
            value={record?.name}
            errors={errors}
            wide
          />
          <TextField label="Dato" name="value" value={record?.value} errors={errors} wide />
          <NotesField label="Notas" name="notes" value={record?.notes} errors={errors} wide />
          {CARD_SIDES.map((side) => (
            <ImageField
              key={side}
              label={SIDE_LABELS[side]}
              image={images[side]}
              exists={!!record && !!files[recordSlot(record.name, side)]}
              onChange={(image) => setImages((current) => ({ ...current, [side]: image }))}
            />
          ))}
        </>
      )}
    </EntityDialog>
  )
}
