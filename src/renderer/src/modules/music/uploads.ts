import { useSyncExternalStore } from 'react'
import { MediaProblem } from './compress-media'
import { eventMedia } from './repository'

export interface UploadStatus {
  running: boolean
  total: number
  /** Archivos ya terminados, bien o mal. */
  done: number
  /** Avance del archivo actual, de 0 a 1. */
  progress: number
  uploaded: number
  repeated: number
  failures: { name: string; message: string }[]
}

/** Fuera de React para que la subida siga, y se vea, aunque se cambie de página. */
const uploads = new Map<string, UploadStatus>()
const listeners = new Set<() => void>()
let queue = Promise.resolve()

const change = (eventId: string, patch: Partial<UploadStatus>) => {
  uploads.set(eventId, { ...uploads.get(eventId)!, ...patch })
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useUpload = (eventId: string): UploadStatus | undefined =>
  useSyncExternalStore(subscribe, () => uploads.get(eventId))

/** Comprime y sube los archivos de uno en uno. Un fallo no detiene el resto. */
export function startUpload(eventId: string, files: File[]): void {
  if (!eventMedia || files.length === 0 || uploads.get(eventId)?.running) return
  const store = eventMedia
  change(eventId, {
    running: true,
    total: files.length,
    done: 0,
    progress: 0,
    uploaded: 0,
    repeated: 0,
    failures: []
  })
  queue = queue.then(async () => {
    for (const file of files) {
      const status = uploads.get(eventId)!
      const next = { done: status.done + 1, progress: 0 }
      try {
        const isNew = await store.upload(eventId, file, (progress) => change(eventId, { progress }))
        change(eventId, {
          ...next,
          ...(isNew ? { uploaded: status.uploaded + 1 } : { repeated: status.repeated + 1 })
        })
      } catch (error) {
        console.error(error)
        const message =
          error instanceof MediaProblem ? error.message : 'No se ha podido subir. Inténtalo de nuevo'
        change(eventId, {
          ...next,
          failures: [...status.failures, { name: file.name, message }]
        })
      }
    }
    change(eventId, { running: false })
  })
}
