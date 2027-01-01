import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { app, BrowserWindow, dialog } from 'electron'
import { registerBankModule } from './bank'
import { openDatabase } from './database'
import { registerDocumentsModule } from './documents'
import { declareMediaScheme } from './event-media'
import { registerHealthModule } from './health'
import { registerMoneyModule } from './money'
import { registerMusicModule } from './music'
import { stopPhoneHelper } from './phone-helper'

declareMediaScheme()

// Permite arrancar con datos de prueba sin tocar la colección real.
const customDataDir = process.env.MONGO_HUB_DATA_DIR
if (customDataDir) {
  const path = resolve(customDataDir)
  mkdirSync(path, { recursive: true })
  app.setPath('userData', path)
}

// Windows solo muestra notificaciones de aplicaciones identificadas; es el appId del instalador.
app.setAppUserModelId(app.isPackaged ? 'dev.danibreadd.mongohub' : process.execPath)

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    title: 'Mongo Hub',
    width: 1240,
    height: 820,
    minWidth: 820,
    minHeight: 560,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (!app.isPackaged && devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.focus()
  })
  app.on('window-all-closed', () => app.quit())

  void app.whenReady().then(() => {
    try {
      const db = openDatabase(join(app.getPath('userData'), 'mongo-hub.db'))
      app.on('will-quit', () => {
        stopPhoneHelper()
        db.close()
      })
      registerMusicModule(db)
      registerDocumentsModule(db)
      registerMoneyModule(db)
      registerBankModule()
      registerHealthModule()
      createWindow()
    } catch (error) {
      dialog.showErrorBox('No se han podido abrir tus datos', String(error))
      app.quit()
    }
  })
}
