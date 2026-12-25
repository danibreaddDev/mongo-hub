import { createHash } from 'node:crypto'
import { basename, resolve } from 'node:path'
import { ipcMain } from 'electron'
import { captureDate } from '@shared/capture-date'
import type { PhoneFile, PhoneFolder } from '@shared/music'
import { MEDIA_SCHEME, mediaKind, mimeType, readEventFolder } from './event-folder'
import { heicPhoto, heicThumbnail, isHeic } from './heic'
import { importFile } from './import-file'
import { phone, type PhoneEntry, type PhoneFileEntry } from './phone-helper'
import { rangeResponse } from './range-response'

const THUMBNAIL_SIZE = 320
const CHUNK_BYTES = 1_000_000

/** Carpeta que hace de móvil, para desarrollar y probar sin conectar ninguno. */
const FAKE_PHONE = process.env.MONGO_HUB_PHONE_DIR

/** La interfaz solo maneja identificadores: no puede pedir rutas que no se le hayan enseñado. */
const known = new Map<string, PhoneEntry | PhoneFileEntry>()

const remember = (entry: PhoneEntry): string => {
  const id = createHash('sha1').update(entry.path).digest('hex')
  known.set(id, entry)
  return id
}
const find = (id: string): PhoneEntry | PhoneFileEntry => {
  const entry = known.get(id)
  if (!entry) throw new Error('El archivo ya no está disponible')
  return entry
}

const withIds = (entries: PhoneEntry[]): PhoneFolder[] =>
  entries.map((entry) => ({ id: remember(entry), name: entry.name }))

async function listDevices(): Promise<PhoneFolder[]> {
  if (process.platform !== 'win32') return []
  if (FAKE_PHONE) {
    const path = resolve(FAKE_PHONE)
    return withIds([{ path, name: basename(path) }])
  }
  // Muchos móviles solo dan un nombre genérico, como «Dispositivo MTP USB».
  return withIds(await phone.devices()).map((device) =>
    /\bMTP\b/i.test(device.name) ? { ...device, name: 'tu móvil' } : device
  )
}

async function listFiles(
  folderId: string,
  onProgress: (count: number) => void
): Promise<PhoneFile[]> {
  return (await phone.files(find(folderId).path, onProgress))
    .flatMap((entry) => {
      const kind = mediaKind(entry.name)
      if (!kind || entry.name.startsWith('.')) return []
      const id = remember(entry)
      return {
        id,
        kind,
        name: entry.name,
        ...captureDate(entry.name, entry.date),
        thumbnailUrl: `${MEDIA_SCHEME}://phone/${id}?thumbnail`,
        url: `${MEDIA_SCHEME}://phone/${id}`
      }
    })
    .sort(
      (a, b) =>
        (b.date ?? '').localeCompare(a.date ?? '') ||
        (b.time ?? '').localeCompare(a.time ?? '') ||
        b.name.localeCompare(a.name)
    )
}

export async function phoneMedia(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const file = find(url.pathname.slice(1)) as PhoneFileEntry
  if (url.search === '?thumbnail') {
    if (isHeic(file.name)) return heicThumbnail(await readWhole(file, true), THUMBNAIL_SIZE)
    // Es normal que no tenga: muchos móviles no dan miniaturas de los vídeos.
    const image = await phone.thumbnail(file.path, THUMBNAIL_SIZE).catch(() => null)
    if (!image) return new Response(null, { status: 404 })
    return new Response(Buffer.from(image, 'base64'), {
      headers: { 'content-type': 'image/jpeg' }
    })
  }
  const contentType = mimeType(file.name)
  if (!contentType || !file.size) return new Response(null, { status: 404 })
  if (isHeic(file.name)) return heicPhoto(file.path, () => readWhole(file, false))
  return rangeResponse(request, file.size, contentType, (range) =>
    readFromPhone(file.path, range, url.search === '?frame')
  )
}

async function readWhole(file: PhoneFileEntry, low: boolean): Promise<Uint8Array> {
  if (!file.size) throw new Error('El archivo está vacío')
  const stream = readFromPhone(file.path, { start: 0, end: file.size - 1 }, low)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Lee del móvil solo lo que el reproductor va pidiendo, sin copiar el archivo entero. */
function readFromPhone(
  path: string,
  range: { start: number; end: number },
  low: boolean
): ReadableStream {
  let position = range.start
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const length = Math.min(CHUNK_BYTES, range.end - position + 1)
        const chunk = Buffer.from(await phone.read(path, position, length, low), 'base64')
        if (chunk.length === 0) throw new Error('El móvil ha dejado de enviar el archivo')
        position += chunk.length
        controller.enqueue(new Uint8Array(chunk))
        if (position > range.end) controller.close()
      }
    },
    { highWaterMark: 0 }
  )
}

export function registerPhone(eventsDir: string): void {
  ipcMain.handle('music:phone:devices', () => listDevices())
  ipcMain.handle('music:phone:folders', async (_event, deviceId: string) =>
    withIds(await phone.folders(find(deviceId).path))
  )
  ipcMain.handle('music:phone:files', (event, folderId: string) =>
    listFiles(folderId, (count) => {
      if (!event.sender.isDestroyed()) event.sender.send('music:phone:progress', folderId, count)
    })
  )
  ipcMain.handle(
    'music:phone:import',
    async (_event, fileId: string, eventName: string, date: string) => {
      const file = find(fileId) as PhoneFileEntry
      const { path: folder } = await readEventFolder(eventsDir, eventName, date)
      if (resolve(folder) === resolve(eventsDir)) throw new Error('El evento no tiene carpeta')
      return importFile(folder, file, (temporary, name) => phone.copy(file.path, temporary, name))
    }
  )
}
