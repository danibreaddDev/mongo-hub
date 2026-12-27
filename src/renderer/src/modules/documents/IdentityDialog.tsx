import { identitySchema, type Identity } from '@shared/documents'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { useDocuments } from './DocumentsLayout'
import { documentsRepository } from './repository'

export function IdentityDialog({
  identity,
  onClose
}: {
  identity: Identity | null
  onClose: () => void
}) {
  const { reload } = useDocuments()

  return (
    <EntityDialog
      title={identity ? 'Editar datos del DNI' : 'Añadir datos del DNI'}
      schema={identitySchema}
      removeLabel="Datos del DNI"
      removeNote="Las imágenes se conservan."
      onSave={async (input) => {
        if (identity) await documentsRepository.identities.update(identity.id, input)
        else await documentsRepository.identities.create(input)
        await reload()
      }}
      onRemove={
        identity
          ? async () => {
              await documentsRepository.identities.remove(identity.id)
              await reload()
            }
          : undefined
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField label="Nombre" name="firstName" value={identity?.firstName} errors={errors} />
          <TextField label="Apellidos" name="lastName" value={identity?.lastName} errors={errors} />
          <TextField
            label="Número con letra"
            name="number"
            value={identity?.number}
            errors={errors}
          />
          <TextField
            label="Número de soporte"
            name="supportNumber"
            value={identity?.supportNumber}
            errors={errors}
          />
          <TextField
            label="Fecha de nacimiento"
            name="birthDate"
            type="date"
            value={identity?.birthDate}
            errors={errors}
          />
          <TextField
            label="Lugar de nacimiento"
            name="birthPlace"
            value={identity?.birthPlace}
            errors={errors}
          />
          <TextField label="Sexo" name="sex" value={identity?.sex} errors={errors} />
          <TextField
            label="Nacionalidad"
            name="nationality"
            value={identity?.nationality}
            errors={errors}
          />
          <TextField
            label="Fecha de emisión"
            name="issueDate"
            type="date"
            value={identity?.issueDate}
            errors={errors}
          />
          <TextField
            label="Válido hasta"
            name="expiryDate"
            type="date"
            value={identity?.expiryDate}
            errors={errors}
          />
          <TextField label="Hijo/a de" name="parents" value={identity?.parents} errors={errors} wide />
          <TextField label="Domicilio" name="address" value={identity?.address} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
