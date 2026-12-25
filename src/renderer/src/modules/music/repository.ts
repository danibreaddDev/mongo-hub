import type { MusicRepository } from '@shared/music'

/** Único punto de acceso a los datos de música. Aquí se conectará Supabase. */
export const musicRepository: MusicRepository = window.hub.music
