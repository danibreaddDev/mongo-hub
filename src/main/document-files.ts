import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { extname, join, parse } from 'node:path'
import {
  DOCUMENT_SLOTS,
  documentFile,
  recordSlotOf,
  type DocumentFile,
  type DocumentFiles,
  type FileSlot
} from '@shared/documents'
import { MEDIA_SCHEME } from './event-folder'

const allows = (slot: string, name: string): boolean =>
  !!documentFile(slot)?.extensions.includes(extname(name).toLowerCase())

const readNames = async (folder: string): Promise<string[]> => {
  try {
    return await readdir(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/** Archivos de un documento, del más reciente al más antiguo. También los copiados a mano. */
async function findFiles(folder: string, slot: string): Promise<DocumentFile[]> {
  const document = documentFile(slot)
  if (!document) return []
  const names = (await readNames(folder)).filter(
    (name) => parse(name).name.toLowerCase() === document.fileName && allows(slot, name)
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
  const records = (await readNames(folder)).flatMap((name) => recordSlotOf(name) ?? [])
  const slots: FileSlot[] = [...DOCUMENT_SLOTS, ...new Set(records)]
  const entries = await Promise.all(
    slots.map(async (slot) => [slot, (await findFiles(folder, slot))[0] ?? null] as const)
  )
  return Object.fromEntries(entries) as DocumentFiles
}

/** Ruta en disco de un documento, o null si no está o no existe ese documento. */
export async function documentPath(folder: string, slot: string): Promise<string | null> {
  const [file] = await findFiles(folder, slot)
  return file ? join(folder, file.name) : null
}

/** Se escribe aparte y se mueve al terminar, para no dejar un archivo a medias. */
export async function saveDocument(
  folder: string,
  slot: FileSlot,
  name: string,
  data: Uint8Array,
  discard: (path: string) => Promise<void>
): Promise<void> {
  const document = documentFile(slot)
  if (!document || !allows(slot, name)) throw new Error('Formato de archivo no admitido')
  await mkdir(folder, { recursive: true })
  const temporary = join(folder, `.guardando-${randomUUID()}`)
  try {
    await writeFile(temporary, data)
    for (const file of await findFiles(folder, slot)) await discard(join(folder, file.name))
    const target = document.fileName + extname(name).toLowerCase()
    await rename(temporary, join(folder, target))
  } finally {
    await rm(temporary, { force: true })
  }
}

/** Pasa el archivo a otro documento. No hace nada si no hay archivo o si el otro ya tiene uno. */
export async function renameDocument(folder: string, from: FileSlot, to: FileSlot): Promise<void> {
  const [file] = await findFiles(folder, from)
  const target = documentFile(to)
  if (!file || !target || (await findFiles(folder, to)).length > 0) return
  await rename(
    join(folder, file.name),
    join(folder, target.fileName + extname(file.name).toLowerCase())
  )
}

export async function removeDocument(
  folder: string,
  slot: FileSlot,
  discard: (path: string) => Promise<void>
): Promise<void> {
  for (const file of await findFiles(folder, slot)) await discard(join(folder, file.name))
}
