import type { DatabaseSync } from 'node:sqlite'
import { ipcMain } from 'electron'
import { albumSchema, eventSchema } from '@shared/music'
import { searchCovers } from './covers'
import { registerEventMedia } from './event-media'
import { exposeStore } from './expose-store'
import { createSqliteStore } from './sqlite-store'

export function registerMusicModule(db: DatabaseSync): void {
  exposeStore('music:albums', createSqliteStore(db, 'music_albums', albumSchema, ['songs']))
  exposeStore('music:events', createSqliteStore(db, 'music_events', eventSchema))
  ipcMain.handle('music:search-covers', (_event, title: string, artist: string) =>
    searchCovers(title, artist)
  )
  registerEventMedia()
}
