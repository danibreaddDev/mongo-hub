import { albumSchema, eventSchema, type MusicRepository } from '@shared/music'
import { supabase } from '../../session/supabase'
import { createSupabaseStore } from '../../session/supabase-store'

/** Datos guardados en este equipo. */
export const localMusic: MusicRepository = window.hub.music

/** Único punto de acceso a los datos de música: Supabase si está configurado; si no, local. */
export const musicRepository: MusicRepository = supabase
  ? {
      albums: createSupabaseStore(supabase, 'music_albums', albumSchema),
      events: createSupabaseStore(supabase, 'music_events', eventSchema)
    }
  : localMusic

export const searchCovers = window.hub.searchCovers
