import { contextBridge, ipcRenderer } from 'electron'
import type { CoverResult, MusicRepository } from '@shared/music'

const store = (channel: string) => ({
  list: () => ipcRenderer.invoke(`${channel}:list`),
  create: (input: unknown) => ipcRenderer.invoke(`${channel}:create`, input),
  update: (id: string, input: unknown) => ipcRenderer.invoke(`${channel}:update`, id, input),
  remove: (id: string) => ipcRenderer.invoke(`${channel}:remove`, id)
})

const music: MusicRepository = {
  albums: store('music:albums'),
  events: store('music:events')
}

const searchCovers = (title: string, artist: string): Promise<CoverResult[]> =>
  ipcRenderer.invoke('music:search-covers', title, artist)

const hub = { music, searchCovers }
export type Hub = typeof hub

contextBridge.exposeInMainWorld('hub', hub)
