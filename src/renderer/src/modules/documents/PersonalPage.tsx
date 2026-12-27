import { ChevronDown, Pencil, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { CARD_SIDES, recordSlot, type PersonalRecord } from '@shared/documents'
import { formatDate } from '@shared/fields'
import { CardScan } from './CardScan'
import { CopyList } from './CopyList'
import { useDocuments } from './DocumentsLayout'
import { HealthCardDialog } from './HealthCardDialog'
import { IdentityDialog } from './IdentityDialog'
import { RecordDialog } from './RecordDialog'

export function PersonalPage() {
  const { records, files } = useDocuments()
  const hasImage = ({ name }: PersonalRecord) =>
    CARD_SIDES.some((side) => files[recordSlot(name, side)])

  return (
    <>
      <header className="page-header">
        <h1>Datos personales</h1>
      </header>
      <div className="bento">
        <IdentitySection />
        <HealthCardSection />
        {records.filter(hasImage).map((record) => (
          <RecordCard key={record.id} record={record} />
        ))}
        <RecordsSection records={records.filter((record) => !hasImage(record))} />
      </div>
    </>
  )
}

function SectionHeader({ title, action }: { title: string; action: ReactNode }) {
  return (
    <div className="section-header">
      <h2>{title}</h2>
      {action}
    </div>
  )
}

/** Añade los datos de un documento o, si ya están, los edita. */
function EditButton({ exists, name, onClick }: { exists: boolean; name: string; onClick: () => void }) {
  return (
    <button
      className="secondary"
      aria-label={`${exists ? 'Editar' : 'Añadir'} datos del ${name}`}
      onClick={onClick}
    >
      {exists ? <Pencil size={16} aria-hidden /> : <Plus size={18} aria-hidden />}
      {exists ? 'Editar' : 'Añadir datos'}
    </button>
  )
}

/** Datos plegados: solo ocupan sitio cuando se van a copiar. */
function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="disclosure">
      <summary>
        {title} <ChevronDown size={18} aria-hidden />
      </summary>
      {children}
    </details>
  )
}

function IdentitySection() {
  const { identity } = useDocuments()
  const [editing, setEditing] = useState(false)

  return (
    <section>
      <SectionHeader
        title="DNI"
        action={<EditButton exists={!!identity} name="DNI" onClick={() => setEditing(true)} />}
      />
      {identity ? (
        <Disclosure title="Ver y copiar datos del DNI">
          <CopyList
            items={[
              { label: 'Número', value: identity.number },
              { label: 'Nombre', value: identity.firstName },
              { label: 'Apellidos', value: identity.lastName },
              { label: 'Nombre completo', value: `${identity.firstName} ${identity.lastName}` },
              { label: 'Fecha de nacimiento', value: formatDate(identity.birthDate) },
              { label: 'Lugar de nacimiento', value: identity.birthPlace },
              { label: 'Sexo', value: identity.sex },
              { label: 'Nacionalidad', value: identity.nationality },
              { label: 'Hijo/a de', value: identity.parents },
              { label: 'Domicilio', value: identity.address },
              { label: 'Número de soporte', value: identity.supportNumber },
              { label: 'Fecha de emisión', value: formatDate(identity.issueDate) },
              { label: 'Válido hasta', value: formatDate(identity.expiryDate) }
            ]}
          />
        </Disclosure>
      ) : (
        <p className="hint">Añade los datos de tu DNI para copiarlos cuando los necesites.</p>
      )}
      <CardScan name="DNI" front="dni-front" back="dni-back" />
      {editing && <IdentityDialog identity={identity} onClose={() => setEditing(false)} />}
    </section>
  )
}

function HealthCardSection() {
  const { healthCard } = useDocuments()
  const [editing, setEditing] = useState(false)

  return (
    <section>
      <SectionHeader
        title="Tarjeta sanitaria (SIP)"
        action={<EditButton exists={!!healthCard} name="SIP" onClick={() => setEditing(true)} />}
      />
      {healthCard ? (
        <Disclosure title="Ver y copiar datos del SIP">
          <CopyList
            items={[
              { label: 'Número SIP', value: healthCard.number },
              { label: 'CIPSNS', value: healthCard.cipsns },
              { label: 'CITE', value: healthCard.cite },
              { label: 'Seguridad Social', value: healthCard.socialSecurityNumber },
              { label: 'Emisión', value: healthCard.issued },
              { label: 'Válida hasta', value: formatDate(healthCard.expiryDate) },
              { label: 'Médico/a', value: healthCard.doctor },
              { label: 'Enfermero/a', value: healthCard.nurse },
              { label: 'Centro de salud', value: healthCard.healthCenter },
              { label: 'Teléfono de cita', value: healthCard.appointmentPhone },
              { label: 'Teléfono de urgencias', value: healthCard.emergencyPhone }
            ]}
          />
        </Disclosure>
      ) : (
        <p className="hint">Añade tu número SIP para copiarlo cuando pidas cita.</p>
      )}
      <CardScan name="SIP" front="sip-front" back="sip-back" />
      {editing && <HealthCardDialog card={healthCard} onClose={() => setEditing(false)} />}
    </section>
  )
}

/** Un dato con imágenes tiene su propia casilla, como el DNI. */
function RecordCard({ record }: { record: PersonalRecord }) {
  const [editing, setEditing] = useState(false)
  const { name, value, notes } = record

  return (
    <section>
      <SectionHeader
        title={name}
        action={
          <button
            className="secondary"
            aria-label={`Editar ${name}`}
            onClick={() => setEditing(true)}
          >
            <Pencil size={16} aria-hidden /> Editar
          </button>
        }
      />
      <Disclosure title="Ver y copiar datos">
        <CopyList
          items={[
            { label: 'Dato', value },
            { label: 'Notas', value: notes }
          ]}
        />
      </Disclosure>
      <CardScan
        name={name}
        front={recordSlot(name, 'front')}
        back={recordSlot(name, 'back')}
        optional
      />
      {editing && <RecordDialog record={record} onClose={() => setEditing(false)} />}
    </section>
  )
}

function RecordsSection({ records }: { records: PersonalRecord[] }) {
  const [editing, setEditing] = useState<PersonalRecord | 'new' | null>(null)

  return (
    <section>
      <SectionHeader
        title="Otros datos"
        action={
          <button className="secondary" onClick={() => setEditing('new')}>
            <Plus size={18} aria-hidden /> Añadir dato
          </button>
        }
      />
      {records.length === 0 ? (
        <p className="hint">Guarda aquí cualquier otro dato que te pidan a menudo.</p>
      ) : (
        <Disclosure title="Ver y copiar otros datos">
          <CopyList
            items={records.map((record) => ({
              label: record.name,
              value: record.value,
              note: record.notes,
              onEdit: () => setEditing(record)
            }))}
          />
        </Disclosure>
      )}
      {editing && (
        <RecordDialog
          record={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
