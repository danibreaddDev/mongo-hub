import type { SupabaseClient } from '@supabase/supabase-js'
import { toRow } from '@shared/columns'
import type { MusicRepository } from '@shared/music'
import type { Stored } from '@shared/store'

const BATCH_SIZE = 500

/**
 * Copia a Supabase lo guardado en este equipo y comprueba que ha llegado todo.
 * Conserva los identificadores, así que repetirla no duplica nada. No borra los
 * datos locales.
 */
export async function importLocalMusic(
  client: SupabaseClient,
  local: MusicRepository,
  remote: MusicRepository
): Promise<void> {
  const copy = async (table: string, items: Stored[], listRemote: () => Promise<Stored[]>) => {
    for (let start = 0; start < items.length; start += BATCH_SIZE) {
      await client
        .from(table)
        .upsert(items.slice(start, start + BATCH_SIZE).map(toRow), {
          onConflict: 'id',
          ignoreDuplicates: true
        })
        .throwOnError()
    }
    const saved = new Set((await listRemote()).map((item) => item.id))
    const missing = items.filter((item) => !saved.has(item.id)).length
    if (missing > 0) throw new Error(`Faltan ${missing} elementos en ${table}`)
  }

  await copy('music_albums', await local.albums.list(), remote.albums.list)
  await copy('music_events', await local.events.list(), remote.events.list)
}
