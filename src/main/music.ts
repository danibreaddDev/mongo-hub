import type { DatabaseSync } from 'node:sqlite'
import { ipcMain } from 'electron'
import { albumSchema, eventSchema, type CollectionStore } from '@shared/music'
import { createSqliteStore } from './sqlite-store'

function exposeStore<Item, Input>(channel: string, store: CollectionStore<Item, Input>): void {
  ipcMain.handle(`${channel}:list`, () => store.list())
  ipcMain.handle(`${channel}:create`, (_event, input: Input) => store.create(input))
  ipcMain.handle(`${channel}:update`, (_event, id: string, input: Input) => store.update(id, input))
  ipcMain.handle(`${channel}:remove`, (_event, id: string) => store.remove(id))
}

export function registerMusicModule(db: DatabaseSync): void {
  exposeStore('music:albums', createSqliteStore(db, 'music_albums', albumSchema))
  exposeStore('music:events', createSqliteStore(db, 'music_events', eventSchema))
}
