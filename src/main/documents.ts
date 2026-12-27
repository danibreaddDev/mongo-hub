import { copyFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import {
  healthCardSchema,
  identitySchema,
  recordSchema,
  vehicleSchema,
  type FileSlot
} from '@shared/documents'
import { registerSecretClipboard } from './clipboard'
import {
  documentPath,
  listDocuments,
  removeDocument,
  renameDocument,
  saveDocument
} from './document-files'
import { exposeStore } from './expose-store'
import { heicToJpeg, isHeic } from './heic'
import { createSqliteStore } from './sqlite-store'

/** Con datos de prueba, los documentos también van aparte. */
const DOCUMENTS_DIR = process.env.MONGO_HUB_DATA_DIR
  ? resolve(process.env.MONGO_HUB_DATA_DIR, 'documentacion')
  : __DOCUMENTS_DIR__

const discard = (path: string): Promise<void> => shell.trashItem(path)

/** Ruta del documento de una dirección hub-media://documents/, o null si no está. */
export const resolveDocumentUrl = (url: string): Promise<string | null> =>
  documentPath(DOCUMENTS_DIR, new URL(url).pathname.slice(1))

export function registerDocumentsModule(db: DatabaseSync): void {
  exposeStore('documents:identities', createSqliteStore(db, 'documents_identities', identitySchema))
  exposeStore(
    'documents:health-cards',
    createSqliteStore(db, 'documents_health_cards', healthCardSchema)
  )
  exposeStore('documents:vehicles', createSqliteStore(db, 'documents_vehicles', vehicleSchema))
  exposeStore('documents:records', createSqliteStore(db, 'documents_records', recordSchema))

  registerSecretClipboard()
  ipcMain.handle('documents:files:list', () => listDocuments(DOCUMENTS_DIR))
  ipcMain.handle(
    'documents:files:save',
    async (_event, slot: FileSlot, name: string, data: ArrayBuffer) => {
      const file = new Uint8Array(data)
      // Fuera de la app casi nadie admite HEIC: se guarda como JPEG para poder entregarlo.
      if (isHeic(name)) {
        await saveDocument(DOCUMENTS_DIR, slot, 'foto.jpg', await heicToJpeg(file), discard)
      } else {
        await saveDocument(DOCUMENTS_DIR, slot, name, file, discard)
      }
    }
  )
  ipcMain.handle('documents:files:rename', (_event, from: FileSlot, to: FileSlot) =>
    renameDocument(DOCUMENTS_DIR, from, to)
  )
  ipcMain.handle('documents:files:remove', (_event, slot: FileSlot) =>
    removeDocument(DOCUMENTS_DIR, slot, discard)
  )
  ipcMain.handle('documents:files:download', async (event, slot: FileSlot) => {
    const source = await documentPath(DOCUMENTS_DIR, slot)
    if (!source) throw new Error('El archivo ya no existe')
    const extension = extname(source).slice(1)
    const { canceled, filePath } = await dialog.showSaveDialog(
      BrowserWindow.fromWebContents(event.sender)!,
      {
        defaultPath: join(app.getPath('downloads'), basename(source)),
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }]
      }
    )
    if (canceled || !filePath) return false
    if (resolve(filePath).toLowerCase() !== source.toLowerCase()) await copyFile(source, filePath)
    return true
  })
}
