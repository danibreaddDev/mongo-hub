import { healthCardSchema, type HealthCard } from '@shared/documents'
import { EntityDialog } from '../../components/EntityDialog'
import { TextField } from '../../components/Field'
import { useDocuments } from './DocumentsLayout'
import { documentsRepository } from './repository'

export function HealthCardDialog({
  card,
  onClose
}: {
  card: HealthCard | null
  onClose: () => void
}) {
  const { reload } = useDocuments()

  return (
    <EntityDialog
      title={card ? 'Editar datos del SIP' : 'Añadir datos del SIP'}
      schema={healthCardSchema}
      removeLabel="Datos del SIP"
      removeNote="Las imágenes se conservan."
      onSave={async (input) => {
        if (card) await documentsRepository.healthCards.update(card.id, input)
        else await documentsRepository.healthCards.create(input)
        await reload()
      }}
      onRemove={
        card
          ? async () => {
              await documentsRepository.healthCards.remove(card.id)
              await reload()
            }
          : undefined
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField
            label="Número SIP"
            name="number"
            placeholder="El del reverso, con el DC"
            value={card?.number}
            errors={errors}
          />
          <TextField
            label="Seguridad Social"
            name="socialSecurityNumber"
            value={card?.socialSecurityNumber}
            errors={errors}
          />
          <TextField
            label="CIPSNS"
            name="cipsns"
            value={card?.cipsns}
            errors={errors}
          />
          <TextField
            label="CITE"
            name="cite"
            value={card?.cite}
            errors={errors}
          />
          <TextField
            label="Emisión"
            name="issued"
            placeholder="Mes/año"
            value={card?.issued}
            errors={errors}
          />
          <TextField
            label="Válida hasta"
            name="expiryDate"
            type="date"
            value={card?.expiryDate}
            errors={errors}
          />
          <TextField
            label="Médico/a"
            name="doctor"
            value={card?.doctor}
            errors={errors}
          />
          <TextField
            label="Enfermero/a"
            name="nurse"
            value={card?.nurse}
            errors={errors}
          />
          <TextField
            label="Centro de salud"
            name="healthCenter"
            value={card?.healthCenter}
            errors={errors}
            wide
          />
          <TextField
            label="Teléfono de cita"
            name="appointmentPhone"
            type="tel"
            value={card?.appointmentPhone}
            errors={errors}
          />
          <TextField
            label="Teléfono de urgencias"
            name="emergencyPhone"
            type="tel"
            value={card?.emergencyPhone}
            errors={errors}
          />
        </>
      )}
    </EntityDialog>
  )
}
