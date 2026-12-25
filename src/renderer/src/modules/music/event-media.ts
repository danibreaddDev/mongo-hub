import type { SupabaseClient } from '@supabase/supabase-js'
import type { EventMediaStore, MediaItem } from '@shared/music'
import { compressMedia } from './compress-media'

const BUCKET = 'event-media'
const PAGE_SIZE = 1000
const URL_SECONDS = 6 * 60 * 60
const THUMBNAIL = '.thumb.webp'

/** Fecha y tamaño del original: ordena por fecha y evita subir dos veces lo mismo. */
const mediaId = (file: File): string => {
  const date = new Date(file.lastModified).toISOString().replace(/\D/g, '')
  return `${date}-${file.size.toString(36)}`
}

/**
 * Archivos en un almacén privado de Supabase, en `usuario/evento/id.ext`, cada uno con
 * su miniatura. No hay tabla: la lista sale de la propia carpeta.
 */
export function createEventMediaStore(client: SupabaseClient): EventMediaStore {
  const bucket = client.storage.from(BUCKET)

  const folderOf = async (eventId: string): Promise<string> => {
    const { data } = await client.auth.getSession()
    if (!data.session) throw new Error('No hay sesión')
    return `${data.session.user.id}/${eventId}`
  }

  const namesIn = async (folder: string): Promise<string[]> => {
    const names: string[] = []
    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: PAGE_SIZE, offset: names.length })
      if (error) throw error
      names.push(...data.map((object) => object.name))
      if (data.length < PAGE_SIZE) return names
    }
  }

  const removePaths = async (paths: string[]): Promise<void> => {
    for (let start = 0; start < paths.length; start += PAGE_SIZE) {
      const { error } = await bucket.remove(paths.slice(start, start + PAGE_SIZE))
      if (error) throw error
    }
  }

  return {
    async list(eventId) {
      const folder = await folderOf(eventId)
      const names = await namesIn(folder)
      if (names.length === 0) return []
      const { data, error } = await bucket.createSignedUrls(
        names.map((name) => `${folder}/${name}`),
        URL_SECONDS
      )
      if (error) throw error
      const urls = new Map(names.map((name, index) => [name, data[index]?.signedUrl ?? '']))
      return names
        .filter((name) => !name.endsWith(THUMBNAIL))
        .sort()
        .map((name): MediaItem => {
          const id = name.slice(0, name.lastIndexOf('.'))
          return {
            id,
            kind: name.endsWith('.mp4') ? 'video' : 'image',
            url: urls.get(name)!,
            thumbnailUrl: urls.get(id + THUMBNAIL) ?? ''
          }
        })
    },
    async upload(eventId, file, onProgress) {
      const folder = await folderOf(eventId)
      const id = mediaId(file)
      const names = await namesIn(folder)
      if (names.includes(`${id}.webp`) || names.includes(`${id}.mp4`)) return false

      const media = await compressMedia(file, onProgress)
      const save = async (name: string, body: Blob) => {
        const { error } = await bucket.upload(`${folder}/${name}`, body, {
          contentType: body.type,
          upsert: true
        })
        if (error) throw error
      }
      // La miniatura va primero: el archivo solo aparece cuando está completo.
      await save(id + THUMBNAIL, media.thumbnail)
      await save(`${id}.${media.extension}`, media.file)
      return true
    },
    async remove(eventId, item) {
      const folder = await folderOf(eventId)
      const extension = item.kind === 'video' ? 'mp4' : 'webp'
      await removePaths([`${folder}/${item.id}.${extension}`, `${folder}/${item.id}${THUMBNAIL}`])
    },
    async removeAll(eventId) {
      const folder = await folderOf(eventId)
      await removePaths((await namesIn(folder)).map((name) => `${folder}/${name}`))
    }
  }
}
