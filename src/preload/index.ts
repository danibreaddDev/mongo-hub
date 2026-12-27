import { contextBridge, ipcRenderer } from 'electron'
import type { DocumentFileStore, DocumentsRepository } from '@shared/documents'
import type { MoneyRepository } from '@shared/money'
import type { CoverResult, EventFolder, MusicRepository, PhoneReader } from '@shared/music'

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

const readEventFolder = (name: string, date: string): Promise<EventFolder> =>
  ipcRenderer.invoke('music:event-folder', name, date)

/** Chromium no sabe leer HEIC. */
const heicToJpeg = (file: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> =>
  ipcRenderer.invoke('music:heic-to-jpeg', file)

const phone: PhoneReader = {
  devices: () => ipcRenderer.invoke('music:phone:devices'),
  folders: (deviceId) => ipcRenderer.invoke('music:phone:folders', deviceId),
  files: (folderId, onProgress) => {
    const listener = (_event: unknown, id: string, count: number) => {
      if (id === folderId) onProgress(count)
    }
    ipcRenderer.on('music:phone:progress', listener)
    return ipcRenderer
      .invoke('music:phone:files', folderId)
      .finally(() => ipcRenderer.off('music:phone:progress', listener))
  },
  importFile: (fileId, eventName, eventDate) =>
    ipcRenderer.invoke('music:phone:import', fileId, eventName, eventDate)
}

const documents: DocumentsRepository = {
  identities: store('documents:identities'),
  healthCards: store('documents:health-cards'),
  vehicles: store('documents:vehicles'),
  records: store('documents:records')
}

const documentFiles: DocumentFileStore = {
  list: () => ipcRenderer.invoke('documents:files:list'),
  save: (slot, name, data) => ipcRenderer.invoke('documents:files:save', slot, name, data),
  rename: (from, to) => ipcRenderer.invoke('documents:files:rename', from, to),
  remove: (slot) => ipcRenderer.invoke('documents:files:remove', slot),
  download: (slot) => ipcRenderer.invoke('documents:files:download', slot)
}

/** Para contraseñas: se borran solas del portapapeles. */
const copySecret = (text: string): Promise<void> =>
  ipcRenderer.invoke('documents:copy-secret', text)

const money: MoneyRepository = {
  transactions: store('money:transactions'),
  subscriptions: store('money:subscriptions')
}

const hub = {
  money,
  music,
  searchCovers,
  readEventFolder,
  heicToJpeg,
  phone,
  documents,
  documentFiles,
  copySecret
}
export type Hub = typeof hub

contextBridge.exposeInMainWorld('hub', hub)
