import { ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { documentFile, recordSlot } from '@shared/documents'

const { extensions } = documentFile(recordSlot('', 'front'))!

interface ImageFieldProps {
  label: string
  /** Imagen elegida; null si se quita la que hay, undefined si no se cambia. */
  image: File | null | undefined
  /** Ya hay una guardada. */
  exists: boolean
  onChange: (image: File | null) => void
}

/** Elige una imagen opcional dentro de un formulario. */
export function ImageField({ label, image, exists, onChange }: ImageFieldProps) {
  const picker = useRef<HTMLInputElement>(null)
  const [failure, setFailure] = useState('')
  const hasImage = image === undefined ? exists : image !== null

  const choose = (file: File) => {
    const valid = extensions.some((extension) => file.name.toLowerCase().endsWith(extension))
    setFailure(valid ? '' : `Formato no admitido. Usa ${extensions.join(', ')}.`)
    if (valid) onChange(file)
  }

  return (
    <div className="field" role="group" aria-label={`Imagen: ${label.toLowerCase()}`}>
      <label>{label} (opcional)</label>
      <div className="image-field">
        <span>{image?.name ?? (hasImage ? 'Imagen guardada' : 'Sin imagen')}</span>
        <button type="button" className="secondary" onClick={() => picker.current!.click()}>
          <ImagePlus size={16} aria-hidden /> {hasImage ? 'Cambiar' : 'Elegir'}
        </button>
        {hasImage && (
          <button type="button" className="link" onClick={() => onChange(null)}>
            Quitar
          </button>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        accept={extensions.join(',')}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) choose(file)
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
