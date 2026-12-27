import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { VEHICLE_TYPE_LABELS, type Vehicle } from '@shared/documents'
import { formatDate } from '@shared/fields'
import { formatKm, maintenanceOf, nextOilChange } from '@shared/vehicle-maintenance'
import { CopyList } from './CopyList'
import { useDocuments } from './DocumentsLayout'
import { VehicleDialog } from './VehicleDialog'

const km = (value: number | null) => (value === null ? null : formatKm(value))

export function VehiclesPage() {
  const { vehicles } = useDocuments()
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)

  return (
    <>
      <header className="page-header">
        <h1>
          Vehículos <span className="count">{vehicles.length}</span>
        </h1>
        <button className="primary" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden /> Añadir vehículo
        </button>
      </header>

      {vehicles.length === 0 && (
        <div className="empty">
          <h2>Aún no hay ningún vehículo</h2>
          <p>Guarda sus datos y te avisaremos del cambio de aceite, la ITV y el seguro.</p>
        </div>
      )}
      {vehicles.map((vehicle) => (
        <article key={vehicle.id} className="vehicle">
          <div className="section-header">
            <h2>
              {vehicle.name} <span className="count">{VEHICLE_TYPE_LABELS[vehicle.type]}</span>
            </h2>
            <button
              className="secondary"
              title={`Editar ${vehicle.name}`}
              onClick={() => setEditing(vehicle)}
            >
              <Pencil size={16} aria-hidden /> Editar
            </button>
          </div>
          <Maintenance vehicle={vehicle} />
          <CopyList
            items={[
              { label: 'Matrícula', value: vehicle.plate },
              { label: 'Marca y modelo', value: vehicle.name },
              { label: 'Bastidor (VIN)', value: vehicle.vin },
              { label: 'Fecha de matriculación', value: formatDate(vehicle.registrationDate) },
              { label: 'Kilómetros actuales', value: km(vehicle.currentKm) },
              { label: 'Último cambio de aceite', value: formatDate(vehicle.oilChangeDate) },
              { label: 'Aceite cambiado a los', value: km(vehicle.oilChangeKm) },
              { label: 'Cambiar aceite cada', value: km(vehicle.oilIntervalKm) },
              { label: 'Próximo cambio a los', value: km(nextOilChange(vehicle)) },
              { label: 'Próxima ITV', value: formatDate(vehicle.inspectionDate) },
              { label: 'Aseguradora', value: vehicle.insurer },
              { label: 'Número de póliza', value: vehicle.policyNumber },
              { label: 'Vencimiento del seguro', value: formatDate(vehicle.insuranceExpiry) },
              { label: 'Asistencia en carretera', value: vehicle.assistancePhone },
              { label: 'Notas', value: vehicle.notes }
            ]}
          />
        </article>
      ))}

      {editing && (
        <VehicleDialog
          vehicle={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

/** Lo próximo que toca, con lo que falta para ello. */
function Maintenance({ vehicle }: { vehicle: Vehicle }) {
  const items = maintenanceOf(vehicle)
  if (items.length === 0) {
    return (
      <p className="hint maintenance-hint">
        Edita el vehículo y añade el último cambio de aceite o la próxima ITV para ver cuándo tocan.
      </p>
    )
  }
  return (
    <ul className="maintenance">
      {items.map((item) => (
        <li key={item.name} className={item.status}>
          <span>{item.name}</span>
          <strong>{item.remaining}</strong>
          <small>{item.due}</small>
        </li>
      ))}
    </ul>
  )
}
