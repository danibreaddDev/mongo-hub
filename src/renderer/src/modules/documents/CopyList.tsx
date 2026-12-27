import { Pencil } from 'lucide-react'
import { CopyButton } from './CopyButton'

interface CopyItem {
  label: string
  value: string | null
  note?: string | null
  onEdit?: () => void
}

/** Datos con un botón para copiar cada uno. Los que están vacíos no salen. */
export function CopyList({ items }: { items: CopyItem[] }) {
  return (
    <dl className="data">
      {items.map(
        ({ label, value, note, onEdit }, index) =>
          value && (
            <div key={index}>
              <dt>{label}</dt>
              <dd>
                <span>
                  {value}
                  {note && <small>{note}</small>}
                </span>
                {onEdit && (
                  <button aria-label={`Editar ${label}`} title="Editar" onClick={onEdit}>
                    <Pencil size={16} aria-hidden />
                  </button>
                )}
                <CopyButton value={value} label={label} />
              </dd>
            </div>
          )
      )}
    </dl>
  )
}
