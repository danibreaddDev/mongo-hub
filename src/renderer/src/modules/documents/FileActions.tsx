import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { documentFile, type FileSlot } from '@shared/documents'
import { useDocuments } from './DocumentsLayout'
import { documentFiles } from './repository'

interface FileActionsProps {
  slot: FileSlot
  label: string
  /** Si ya hay archivo, muestra solo los iconos. */
  compact?: boolean
}

/** Botones para descargar un documento y para subirlo o sustituirlo. */
export function FileActions({ slot, label, compact = false }: FileActionsProps) {
  const { files, reloadFiles } = useDocuments()
  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const { extensions } = documentFile(slot)!
  const exists = !!files[slot]
  const iconOnly = compact && exists

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    setFailure('')
    try {
      await action()
    } catch (error) {
      console.error(error)
      setFailure(message)
    } finally {
      setBusy(false)
    }
  }

  const upload = (file: File) => {
    if (!extensions.some((extension) => file.name.toLowerCase().endsWith(extension))) {
      setFailure(`Formato no admitido. Usa ${extensions.join(', ')}.`)
      return
    }
    void run(async () => {
      await documentFiles.save(slot, file.name, await file.arrayBuffer())
      await reloadFiles()
    }, 'No se ha podido guardar el archivo. Si está abierto en otro programa, ciérralo.')
  }

  return (
    <div className={iconOnly ? 'file-actions compact' : 'file-actions'}>
      {exists && (
        <button
          className={compact ? 'secondary' : 'primary'}
          disabled={busy}
          title={`Descargar ${label}`}
          aria-label={`Descargar ${label}`}
          onClick={() =>
            void run(() => documentFiles.download(slot), 'No se ha podido descargar el archivo.')
          }
        >
          <Download size={18} aria-hidden /> {!iconOnly && 'Descargar'}
        </button>
      )}
      <button
        className={exists ? 'secondary' : 'primary'}
        disabled={busy}
        title={`${exists ? 'Sustituir' : 'Subir'} ${label}`}
        aria-label={`${exists ? 'Sustituir' : 'Subir'} ${label}`}
        onClick={() => picker.current!.click()}
      >
        <Upload size={18} aria-hidden /> {!iconOnly && (exists ? 'Sustituir' : 'Subir')}
      </button>
      <input
        ref={picker}
        type="file"
        accept={extensions.join(',')}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) upload(file)
          event.target.value = ''
        }}
      />
      {failure && (
        <p className="field-error" role="alert">
          {failure}
        </p>
      )}
    </div>
  )
}
