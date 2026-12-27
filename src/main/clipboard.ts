import { app, clipboard, ipcMain } from 'electron'

const CLEAR_AFTER = 30_000

/** Copia contraseñas y las borra del portapapeles al rato, o al cerrar la app. */
export function registerSecretClipboard(): void {
  let secret: string | null = null
  let timer: NodeJS.Timeout | undefined

  const clear = async () => {
    clearTimeout(timer)
    const copied = secret
    secret = null
    // Si mientras tanto se ha copiado otra cosa, no se toca.
    if (copied !== null && (await clipboard.readText()) === copied) clipboard.clear()
  }

  ipcMain.handle('documents:copy-secret', async (_event, text: string) => {
    clearTimeout(timer)
    await clipboard.writeText(text)
    secret = text
    timer = setTimeout(() => void clear().catch(console.error), CLEAR_AFTER)
  })

  // Leer el portapapeles es asíncrono: se retrasa el cierre hasta haberlo borrado.
  app.on('before-quit', (event) => {
    if (secret === null) return
    event.preventDefault()
    void clear()
      .catch(console.error)
      .finally(() => app.quit())
  })
}
