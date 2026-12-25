import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'

const sizeOf = async (path: string): Promise<number | null> => {
  try {
    return (await stat(path)).size
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

/** Nombre sin carpetas ni caracteres que Windows no admite. */
const safeName = (name: string): string => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')

/**
 * Trae un archivo a la carpeta sin sobrescribir nunca: si ya está (mismo nombre y tamaño)
 * devuelve false, y si el nombre lo usa otro archivo, añade un número. Se copia aparte y se
 * mueve al terminar, para que una copia cortada no deje un archivo a medias.
 */
export async function importFile(
  folder: string,
  file: { name: string; size: number | null },
  copy: (temporaryFolder: string, name: string) => Promise<unknown>
): Promise<boolean> {
  const name = safeName(file.name)
  const extension = extname(name)
  const base = name.slice(0, name.length - extension.length)

  /** Primer nombre libre, o null si el archivo ya está. */
  const findName = async (size: number | null): Promise<string | null> => {
    for (let copyNumber = 1; ; copyNumber++) {
      const candidate = copyNumber === 1 ? name : `${base} (${copyNumber})${extension}`
      const existing = await sizeOf(join(folder, candidate))
      if (existing === null) return candidate
      if (existing === size) return null
    }
  }

  await mkdir(folder, { recursive: true })
  if (file.size !== null && !(await findName(file.size))) return false

  const temporary = await mkdtemp(join(folder, '.copiando-'))
  try {
    await copy(temporary, name)
    const size = await sizeOf(join(temporary, name))
    if (size === null || (file.size !== null && size !== file.size)) {
      throw new Error('La copia no está completa')
    }
    const target = await findName(size)
    if (!target) return false
    await rename(join(temporary, name), join(folder, target))
    return true
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}
