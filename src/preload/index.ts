import { contextBridge, ipcRenderer } from 'electron'
import type { BankReader, BankResult } from '@shared/bank'
import type { DocumentFileStore, DocumentsRepository } from '@shared/documents'
import type { HealthRepository, HealthResult } from '@shared/health'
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
  subscriptions: store('money:subscriptions'),
  bankMovements: store('money:bank-movements'),
  budgets: store('money:budgets')
}

/** Cada método devuelve su resultado o el motivo del fallo; lo interpreta bank.ts. */
type BankBridge = {
  [Name in keyof BankReader]: (
    ...args: Parameters<BankReader[Name]>
  ) => Promise<BankResult<Awaited<ReturnType<BankReader[Name]>>>>
}

const bank: BankBridge = {
  status: () => ipcRenderer.invoke('bank:status'),
  setup: (setup) => ipcRenderer.invoke('bank:setup', setup),
  start: (id) => ipcRenderer.invoke('bank:start', id),
  finish: (address, since) => ipcRenderer.invoke('bank:finish', address, since),
  read: (force) => ipcRenderer.invoke('bank:read', force),
  disconnect: (id) => ipcRenderer.invoke('bank:disconnect', id)
}

/** Cada método devuelve su resultado o el motivo del fallo; lo interpreta el repositorio. */
type HealthBridge = {
  [Name in keyof HealthRepository]: (
    ...args: Parameters<HealthRepository[Name]>
  ) => Promise<HealthResult<Awaited<ReturnType<HealthRepository[Name]>>>>
}

const health: HealthBridge = {
  status: () => ipcRenderer.invoke('health:status'),
  connect: (connection) => ipcRenderer.invoke('health:connect', connection),
  disconnect: () => ipcRenderer.invoke('health:disconnect'),
  checkIns: () => ipcRenderer.invoke('health:check-ins'),
  training: (tab) => ipcRenderer.invoke('health:training', tab),
  recentTraining: () => ipcRenderer.invoke('health:recent-training'),
  food: () => ipcRenderer.invoke('health:food'),
  saveCheckIn: (kind, writes) => ipcRenderer.invoke('health:save-check-in', kind, writes),
  saveTraining: (tab, writes) => ipcRenderer.invoke('health:save-training', tab, writes),
  addTrainingWeek: () => ipcRenderer.invoke('health:add-training-week')
}

const hub = {
  bank,
  health,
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
