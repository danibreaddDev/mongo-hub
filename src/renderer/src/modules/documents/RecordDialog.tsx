import { recordSchema, type PersonalRecord } from '@shared/documents'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, TextField } from '../../components/Field'
import { useDocuments } from './DocumentsLayout'
import { documentsRepository } from './repository'

export function RecordDialog({
  record,
  onClose
}: {
  record?: PersonalRecord
  onClose: () => void
}) {
  const { reload } = useDocuments()

  return (
    <EntityDialog
      title={record ? 'Editar dato' : 'Añadir dato'}
      schema={recordSchema}
      removeLabel={record?.name}
      onSave={async (input) => {
        if (record) await documentsRepository.records.update(record.id, input)
        else await documentsRepository.records.create(input)
        await reload()
      }}
      onRemove={
        record &&
        (async () => {
          await documentsRepository.records.remove(record.id)
          await reload()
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
        </>
      )}
    </EntityDialog>
  )
}
