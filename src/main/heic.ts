import type { Worker } from 'node:worker_threads'
import { nativeImage } from 'electron'
import type { Bitmap } from './heic-decoder'
import createHeicWorker from './heic-worker?nodeWorker'

const IDLE_MS = 60_000
const MAX_PHOTOS = 6

type Answer = { id: number; bitmap: Bitmap } | { id: number; error: string }
interface Job {
  resolve: (bitmap: Bitmap) => void
  reject: (error: Error) => void
}

/** Hilo aparte que se abre al usarlo y se cierra solo: una foto entera ocupa mucha memoria. */
function createDecoder(): (file: Uint8Array, side?: number) => Promise<Bitmap> {
  let worker: Worker | null = null
  let idleTimer: NodeJS.Timeout | undefined
  let lastId = 0
  const jobs = new Map<number, Job>()

  const start = (): Worker => {
    const thread = createHeicWorker({})
    const stop = (error: Error) => {
      if (worker !== thread) return
      worker = null
      for (const job of jobs.values()) job.reject(error)
      jobs.clear()
    }
    thread.on('error', stop)
    thread.on('exit', () => stop(new Error('Se ha cerrado el lector de HEIC')))
    thread.on('message', (answer: Answer) => {
      const job = jobs.get(answer.id)
      jobs.delete(answer.id)
      if (jobs.size === 0) idleTimer = setTimeout(() => void thread.terminate(), IDLE_MS)
      if ('bitmap' in answer) job?.resolve(answer.bitmap)
      else job?.reject(new Error(answer.error))
    })
    return thread
  }

  return (file, side) =>
    new Promise((resolve, reject) => {
      clearTimeout(idleTimer)
      worker ??= start()
      const id = ++lastId
      jobs.set(id, { resolve, reject })
      worker.postMessage({ id, file, side })
    })
}

/** Cada cosa en su hilo: abrir una foto no espera a que acaben las miniaturas. */
const decodePhoto = createDecoder()
const decodeThumbnail = createDecoder()

const toJpeg = ({ data, width, height }: Bitmap, quality: number): Uint8Array<ArrayBuffer> => {
  const pixels = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  return new Uint8Array(nativeImage.createFromBitmap(pixels, { width, height }).toJPEG(quality))
}

export const isHeic = (name: string): boolean => /\.hei[cf]$/i.test(name)

export const heicToJpeg = async (file: Uint8Array): Promise<Uint8Array<ArrayBuffer>> =>
  toJpeg(await decodePhoto(file), 92)

const jpegResponse = (jpeg: Uint8Array<ArrayBuffer>): Response =>
  new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } })

export const heicThumbnail = async (file: Uint8Array, side: number): Promise<Response> =>
  jpegResponse(toJpeg(await decodeThumbnail(file, side), 80))

/** Últimas fotos abiertas: así pasar de una a otra y volver no las descodifica de nuevo. */
const photos = new Map<string, Promise<Uint8Array<ArrayBuffer>>>()

export async function heicPhoto(key: string, read: () => Promise<Uint8Array>): Promise<Response> {
  const photo = photos.get(key) ?? read().then(heicToJpeg)
  photos.delete(key)
  photos.set(key, photo)
  photo.catch(() => photos.delete(key))
  if (photos.size > MAX_PHOTOS) photos.delete(photos.keys().next().value!)
  return jpegResponse(await photo)
}
