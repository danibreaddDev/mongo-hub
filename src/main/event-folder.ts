import type { Dirent } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { EventFolder, MediaKind } from '@shared/music'

export const MEDIA_SCHEME = 'hub-media'
const MEDIA_ORIGIN = `${MEDIA_SCHEME}://events/`

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.heic': 'image/heic',
  '.heif': 'image/heic',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/webm'
}
const UNSUPPORTED: Record<string, MediaKind> = {
  '.tif': 'image',
  '.tiff': 'image',
  '.dng': 'image',
  '.avi': 'video',
  '.wmv': 'video',
  '.mpg': 'video',
  '.mts': 'video',
  '.3gp': 'video'
}

export const mimeType = (path: string): string | undefined => MIME_TYPES[extname(path).toLowerCase()]

/** Reconoce también las fotos y vídeos que la app no puede mostrar. */
export function mediaKind(name: string): MediaKind | null {
  const extension = extname(name).toLowerCase()
  const known = MIME_TYPES[extension]?.split('/')[0] ?? UNSUPPORTED[extension]
  return (known as MediaKind | undefined) ?? null
}

/** «Mad Cool: Año 1» → «mad_cool_ano_1» */
const folderName = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')

const readDirectory = async (path: string, recursive = false): Promise<Dirent[]> => {
  try {
    return await readdir(path, { withFileTypes: true, recursive })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/**
 * Busca la carpeta del evento sin distinguir mayúsculas, tildes ni separadores.
 * Si hay una con el año («mad_cool_2026»), tiene preferencia: así se distinguen
 * las ediciones de un mismo festival.
 */
export async function readEventFolder(root: string, name: string, date: string): Promise<EventFolder> {
  const base = folderName(name)
  const folders = (await readDirectory(root)).filter((entry) => entry.isDirectory())
  const find = (wanted: string) => folders.find((entry) => folderName(entry.name) === wanted)
  const folder = base ? (find(`${base}_${date.slice(0, 4)}`) ?? find(base)) : undefined
  if (!folder) return { path: join(root, base), exists: false, items: [], unsupported: 0 }

  const path = join(root, folder.name)
  const files = (await readDirectory(path, true))
    .filter((entry) => entry.isFile() && !entry.parentPath.includes(`${sep}.`))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))

  return {
    path,
    exists: true,
    items: files.filter(mimeType).map((file) => {
      const url = MEDIA_ORIGIN + file.split(sep).map(encodeURIComponent).join('/')
      const kind = mimeType(file)!.split('/')[0] as MediaKind
      return { id: file, kind, url, thumbnailUrl: `${url}?thumbnail` }
    }),
    unsupported: files.filter((file) => extname(file).toLowerCase() in UNSUPPORTED).length
  }
}

/** Ruta en disco de una dirección hub-media://, o null si no es una foto o vídeo de la carpeta. */
export function resolveMediaUrl(root: string, url: string): string | null {
  let path: string
  try {
    path = resolve(root, decodeURIComponent(new URL(url).pathname).slice(1))
  } catch {
    return null
  }
  const inside = relative(resolve(root), path)
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) return null
  return mimeType(path) ? path : null
}

/** Interpreta la cabecera Range. null: no se puede servir ese tramo. */
export function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  return start <= end ? { start, end } : null
}
