import {
  albumSchema,
  eventSchema,
  type EventMediaStore,
  type MusicRepository
} from '@shared/music'
import { supabase } from '../../session/supabase'
import { createSupabaseStore } from '../../session/supabase-store'
import { createEventMediaStore } from './event-media'

/** Datos guardados en este equipo. */
export const localMusic: MusicRepository = window.hub.music

/** Único punto de acceso a los datos de música: Supabase si está configurado; si no, local. */
export const musicRepository: MusicRepository = supabase
  ? {
      albums: createSupabaseStore(supabase, 'music_albums', albumSchema),
      events: createSupabaseStore(supabase, 'music_events', eventSchema)
    }
  : localMusic

/** Fotos y vídeos subidos. null sin Supabase: entonces solo se ven los de este equipo. */
export const eventMedia: EventMediaStore | null = supabase ? createEventMediaStore(supabase) : null

export const { searchCovers, readEventFolder, phone } = window.hub
