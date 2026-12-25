import { parentPort } from 'node:worker_threads'
import { decodeHeic } from './heic-decoder'

const port = parentPort!

port.on('message', ({ id, file, side }: { id: number; file: Uint8Array; side?: number }) => {
  try {
    const bitmap = decodeHeic(file, side)
    port.postMessage({ id, bitmap }, [bitmap.data.buffer as ArrayBuffer])
  } catch (error) {
    port.postMessage({ id, error: String(error) })
  }
})
