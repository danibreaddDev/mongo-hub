import type { DocumentSlot } from '@shared/documents'
import { useDocuments } from './DocumentsLayout'
import { FileActions } from './FileActions'

const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'long' })

const FILES: { slot: DocumentSlot; title: string; hint: string }[] = [
  { slot: 'cv', title: 'Curriculum Vitae', hint: 'Súbelo en PDF o Word.' },
  { slot: 'work-history', title: 'Vida laboral', hint: 'Sube el informe en PDF.' },
  {
    slot: 'certificate',
    title: 'Firma digital',
    hint: 'Sube el certificado (.p12 o .pfx). No guardes aquí su contraseña.'
  }
]

export function FilesPage() {
  const { files } = useDocuments()
  return (
    <>
      <header className="page-header">
        <h1>Archivos</h1>
      </header>
      <ul className="files">
        {FILES.map(({ slot, title, hint }) => {
          const file = files[slot]
          return (
            <li key={slot}>
              <div>
                <h2>{title}</h2>
                <p className="hint">
                  {file
                    ? `${file.name.split('.').at(-1)!.toUpperCase()} · Archivo del ${dateFormat.format(new Date(file.modifiedAt))}`
                    : hint}
                </p>
              </div>
              <FileActions slot={slot} label={title} />
            </li>
          )
        })}
      </ul>
    </>
  )
}
