import { VEHICLE_TYPE_LABELS, vehicleSchema, type Vehicle } from '@shared/documents'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, SelectField, TextField } from '../../components/Field'
import { useDocuments } from './DocumentsLayout'
import { documentsRepository } from './repository'

export function VehicleDialog({ vehicle, onClose }: { vehicle?: Vehicle; onClose: () => void }) {
  const { reload } = useDocuments()

  return (
    <EntityDialog
      title={vehicle ? 'Editar vehículo' : 'Añadir vehículo'}
      schema={vehicleSchema}
      removeLabel={vehicle?.name}
      onSave={async (input) => {
        if (vehicle) await documentsRepository.vehicles.update(vehicle.id, input)
        else await documentsRepository.vehicles.create(input)
        await reload()
      }}
      onRemove={
        vehicle &&
        (async () => {
          await documentsRepository.vehicles.remove(vehicle.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField label="Marca y modelo" name="name" value={vehicle?.name} errors={errors} wide />
          <SelectField
            label="Tipo"
            name="type"
            value={vehicle?.type ?? 'car'}
            options={VEHICLE_TYPE_LABELS}
            errors={errors}
          />
          <TextField label="Matrícula" name="plate" value={vehicle?.plate} errors={errors} />
          <TextField label="Bastidor (VIN)" name="vin" value={vehicle?.vin} errors={errors} wide />
          <TextField
            label="Fecha de matriculación"
            name="registrationDate"
            type="date"
            value={vehicle?.registrationDate}
            errors={errors}
          />
          <TextField
            label="Kilómetros actuales"
            name="currentKm"
            inputMode="numeric"
            value={vehicle?.currentKm}
            errors={errors}
          />
          <TextField
            label="Último cambio de aceite"
            name="oilChangeDate"
            type="date"
            value={vehicle?.oilChangeDate}
            errors={errors}
          />
          <TextField
            label="Kilómetros en ese cambio"
            name="oilChangeKm"
            inputMode="numeric"
            value={vehicle?.oilChangeKm}
            errors={errors}
          />
          <TextField
            label="Cambiar aceite cada (km)"
            name="oilIntervalKm"
            inputMode="numeric"
            placeholder="Lo que indique el manual"
            value={vehicle?.oilIntervalKm}
            errors={errors}
          />
          <TextField
            label="Próxima ITV"
            name="inspectionDate"
            type="date"
            value={vehicle?.inspectionDate}
            errors={errors}
          />
          <TextField label="Aseguradora" name="insurer" value={vehicle?.insurer} errors={errors} />
          <TextField
            label="Número de póliza"
            name="policyNumber"
            value={vehicle?.policyNumber}
            errors={errors}
          />
          <TextField
            label="Vencimiento del seguro"
            name="insuranceExpiry"
            type="date"
            value={vehicle?.insuranceExpiry}
            errors={errors}
          />
          <TextField
            label="Asistencia en carretera"
            name="assistancePhone"
            type="tel"
            value={vehicle?.assistancePhone}
            errors={errors}
          />
          <NotesField label="Notas" name="notes" value={vehicle?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
