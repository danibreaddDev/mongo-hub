import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { extname, join, parse } from 'node:path'
import {
  DOCUMENT_FILES,
  DOCUMENT_SLOTS,
  type DocumentFile,
  type DocumentFiles,
  type DocumentSlot
} from '@shared/documents'
import { MEDIA_SCHEME } from './event-folder'

const allows = (slot: DocumentSlot, name: string): boolean =>
  DOCUMENT_FILES[slot].extensions.includes(extname(name).toLowerCase())

const readNames = async (folder: string): Promise<string[]> => {
  try {
    return await readdir(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/** Archivos de un documento, del más reciente al más antiguo. También los copiados a mano. */
async function findFiles(folder: string, slot: DocumentSlot): Promise<DocumentFile[]> {
  const names = (await readNames(folder)).filter(
    (name) => parse(name).name.toLowerCase() === DOCUMENT_FILES[slot].fileName && allows(slot, name)
  )
  const files = await Promise.all(
    names.map(async (name) => {
      const { size, mtimeMs } = await stat(join(folder, name))
      const url = `${MEDIA_SCHEME}://documents/${slot}?v=${mtimeMs}-${size}`
      return { name, size, modifiedAt: new Date(mtimeMs).toISOString(), url }
    })
  )
  return files.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
}

export async function listDocuments(folder: string): Promise<DocumentFiles> {
  const entries = await Promise.all(
    DOCUMENT_SLOTS.map(async (slot) => [slot, (await findFiles(folder, slot))[0] ?? null] as const)
  )
  return Object.fromEntries(entries) as DocumentFiles
}

/** Ruta en disco de un documento, o null si no está o no existe ese documento. */
export async function documentPath(folder: string, slot: string): Promise<string | null> {
  if (!Object.hasOwn(DOCUMENT_FILES, slot)) return null
  const [file] = await findFiles(folder, slot as DocumentSlot)
  return file ? join(folder, file.name) : null
}

/** Se escribe aparte y se mueve al terminar, para no dejar un archivo a medias. */
export async function saveDocument(
  folder: string,
  slot: DocumentSlot,
  name: string,
  data: Uint8Array,
  discard: (path: string) => Promise<void>
): Promise<void> {
  if (!allows(slot, name)) throw new Error('Formato de archivo no admitido')
  await mkdir(folder, { recursive: true })
  const temporary = join(folder, `.guardando-${randomUUID()}`)
  try {
    await writeFile(temporary, data)
    for (const file of await findFiles(folder, slot)) await discard(join(folder, file.name))
    const target = DOCUMENT_FILES[slot].fileName + extname(name).toLowerCase()
    await rename(temporary, join(folder, target))
  } finally {
    await rm(temporary, { force: true })
  }
}
