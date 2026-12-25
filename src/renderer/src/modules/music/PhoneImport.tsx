import { Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { MusicEvent, PhoneFolder } from '@shared/music'
import { PhonePicker } from './PhonePicker'
import { phone } from './repository'

const CHECK_MS = 4000

export interface PhoneImportProps {
  event: MusicEvent
  /** Se llama al cerrar el selector: puede haber archivos nuevos en la carpeta. */
  onFinish: () => void
}

/** Muestra un botón por cada móvil conectado. Aparece y desaparece solo al enchufarlo. */
export function PhoneImport({ event, onFinish }: PhoneImportProps) {
  const [devices, setDevices] = useState<PhoneFolder[]>([])
  const [open, setOpen] = useState<PhoneFolder | null>(null)

  useEffect(() => {
    if (open) return
    let timer: number
    let stopped = false
    const check = async () => {
      try {
        const found = await phone.devices()
        if (!stopped) setDevices(found)
      } catch (error) {
        console.error(error)
        if (!stopped) setDevices([])
      }
      if (!stopped) timer = window.setTimeout(check, CHECK_MS)
    }
    void check()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [open])

  return (
    <>
      {devices.length > 0 && (
        <div className="phones">
          {devices.map((device) => (
            <button key={device.id} className="primary" onClick={() => setOpen(device)}>
              <Smartphone size={18} aria-hidden /> Añadir desde {device.name}
            </button>
          ))}
        </div>
      )}
      {open && (
        <PhonePicker
          device={open}
          event={event}
          onClose={() => {
            setOpen(null)
            onFinish()
          }}
        />
      )}
    </>
  )
}
