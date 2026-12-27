import { ipcMain } from 'electron'
import type { CollectionStore } from '@shared/store'

/** Hace accesible un almacén desde las pantallas, a través de `src/preload/index.ts`. */
export function exposeStore<Item, Input>(channel: string, store: CollectionStore<Item, Input>): void {
  ipcMain.handle(`${channel}:list`, () => store.list())
  ipcMain.handle(`${channel}:create`, (_event, input: Input) => store.create(input))
  ipcMain.handle(`${channel}:update`, (_event, id: string, input: Input) => store.update(id, input))
  ipcMain.handle(`${channel}:remove`, (_event, id: string) => store.remove(id))
}
