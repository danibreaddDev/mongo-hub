import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { ipcMain, nativeImage, protocol } from 'electron'
import { resolveDocumentUrl } from './documents'
import { MEDIA_SCHEME, mimeType, readEventFolder, resolveMediaUrl } from './event-folder'
import { heicPhoto, heicThumbnail, heicToJpeg, isHeic } from './heic'
import { phoneMedia, registerPhone } from './phone'
import { rangeResponse } from './range-response'

const EVENTS_DIR = resolve(process.env.MONGO_HUB_EVENTS_DIR || 'D:/fotos/eventos')
const THUMBNAIL_SIZE = 480

/** Electron exige declararlo antes de que la app esté lista. */
export function declareMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true } }
  ])
}

export function registerEventMedia(): void {
  ipcMain.handle('music:event-folder', (_event, name: string, date: string) =>
    readEventFolder(EVENTS_DIR, name, date)
  )
  ipcMain.handle('music:heic-to-jpeg', (_event, file: ArrayBuffer) =>
    heicToJpeg(new Uint8Array(file))
  )
  registerPhone(EVENTS_DIR)
  protocol.handle(MEDIA_SCHEME, async (request) => {
    try {
      const { host } = new URL(request.url)
      if (host === 'phone') return await phoneMedia(request)
      if (host === 'documents') {
        const document = await resolveDocumentUrl(request.url)
        return document && mimeType(document)
          ? await file(document, request)
          : new Response(null, { status: 404 })
      }
      const path = resolveMediaUrl(EVENTS_DIR, request.url)
      if (!path) return new Response(null, { status: 404 })
      return new URL(request.url).search === '?thumbnail'
        ? await thumbnail(path, request)
        : await file(path, request)
    } catch (error) {
      console.error(error)
      return new Response(null, { status: 404 })
    }
  })
}

/** Miniatura de Windows, también para vídeos. Si no la hay, las fotos se sirven enteras. */
async function thumbnail(path: string, request: Request): Promise<Response> {
  if (isHeic(path)) return heicThumbnail(await readFile(path), THUMBNAIL_SIZE)
  try {
    const size = { width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE }
    const image = await nativeImage.createThumbnailFromPath(path, size)
    return new Response(new Uint8Array(image.toJPEG(80)), {
      headers: { 'content-type': 'image/jpeg' }
    })
  } catch (error) {
    if (mimeType(path)!.startsWith('image/')) return file(path, request)
    throw error
  }
}

async function file(path: string, request: Request): Promise<Response> {
  const { size, mtimeMs } = await stat(path)
  if (isHeic(path)) return heicPhoto(`${path}|${mtimeMs}`, () => readFile(path))
  return rangeResponse(
    request,
    size,
    mimeType(path)!,
    (range) => Readable.toWeb(createReadStream(path, range)) as ReadableStream
  )
}
