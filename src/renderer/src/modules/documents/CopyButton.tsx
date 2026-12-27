import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'

interface CopyButtonProps {
  value: string
  /** Qué se copia, para quien no ve la fila. */
  label: string
  text?: string
  /** Cómo copiarlo, si no vale el portapapeles normal. */
  copyWith?: (value: string) => Promise<void>
}

const writeText = (value: string) => navigator.clipboard.writeText(value)

export function CopyButton({
  value,
  label,
  text = 'Copiar',
  copyWith = writeText
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  const copy = async () => {
    try {
      await copyWith(value)
      setStatus('copied')
    } catch (error) {
      console.error(error)
      setStatus('failed')
    }
  }

  return (
    <button className="copy" title={`Copiar ${label}`} onClick={() => void copy()}>
      {status === 'copied' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      <span role="status">
        {status === 'copied' ? 'Copiado' : status === 'failed' ? 'Error' : text}
      </span>
    </button>
  )
}
