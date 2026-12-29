import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, ipcMain, safeStorage, shell } from 'electron'
import { localDate } from '@shared/event-dates'
import {
  CHECK_INS,
  HealthError,
  mondayOf,
  normalize,
  type CellWrite,
  type CheckInKind,
  type CheckIns,
  type HealthConnection,
  type HealthResult,
  type HealthStatus
} from '@shared/health'
import { z } from 'zod'
import { askPermission, createAccess, revokePermission } from './google-auth'
import { createSpreadsheet, sheetIdFrom } from './google-sheets'
import { createHealthSheetStore } from './health-sheet-store'

const savedSchema = z.object({
  sheetId: z.string(),
  clientId: z.string(),
  clientSecret: z.string(),
  /** null cuando Google ya no lo acepta. */
  refreshToken: z.string().nullable(),
  /** Lunes desde el que se avisa de las revisiones pendientes. */
  since: z.string()
})
type Saved = z.output<typeof savedSchema>

const connectionSchema = z.object({
  sheetUrl: z.string(),
  clientId: z.string().trim().min(1),
  clientSecret: z.string().trim().min(1)
})

const cellValue = z.union([z.string().max(5000), z.number(), z.null()])
const writesSchema = z.array(
  z.object({ cell: z.string(), key: z.string(), value: cellValue, next: cellValue })
)

/** La conexión con la hoja se guarda cifrada en este equipo: permite entrar en la cuenta. */
export function registerHealthModule(): void {
  const file = join(app.getPath('userData'), 'health-sheet.bin')
  let saved: Saved | null | undefined
  let store: ReturnType<typeof createHealthSheetStore> | undefined

  const open = ({ sheetId, refreshToken, ...client }: Saved & { refreshToken: string }) =>
    createSpreadsheet(sheetId, createAccess(client, refreshToken))

  const load = async (): Promise<Saved | null> => {
    if (saved !== undefined) return saved
    try {
      const { result } = await safeStorage.decryptStringAsync(await readFile(file))
      saved = savedSchema.parse(JSON.parse(result))
    } catch (error) {
      // Sin archivo es que nunca se ha conectado; si no se puede leer, hay que conectar otra vez.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error(error)
      saved = null
    }
    return saved
  }

  const keep = async (next: Saved) => {
    const temporary = `${file}.tmp`
    await writeFile(temporary, await safeStorage.encryptStringAsync(JSON.stringify(next)))
    await rename(temporary, file)
    saved = next
    store = undefined
  }

  const getStore = async () => {
    const current = await load()
    if (!current?.refreshToken) {
      throw new HealthError('Conecta tu hoja de Google.', 'disconnected')
    }
    store ??= createHealthSheetStore(open({ ...current, refreshToken: current.refreshToken }))
    return store
  }

  const connect = async (input?: HealthConnection) => {
    const previous = await load()
    let target: Pick<Saved, 'sheetId' | 'clientId' | 'clientSecret'>
    if (input) {
      const { sheetUrl, ...client } = connectionSchema.parse(input)
      const sheetId = sheetIdFrom(sheetUrl)
      if (!sheetId) throw new HealthError('Ese enlace no es de una hoja de cálculo de Google.')
      target = { sheetId, ...client }
    } else if (previous) {
      target = previous
    } else {
      throw new HealthError('Faltan los datos de la conexión.')
    }

    const next = {
      sheetId: target.sheetId,
      clientId: target.clientId,
      clientSecret: target.clientSecret,
      refreshToken: await askPermission(target, (url) => shell.openExternal(url)),
      since: previous?.sheetId === target.sheetId ? previous.since : mondayOf(localDate())
    }
    // No se guarda hasta comprobar que la cuenta puede leerla y que es la hoja esperada.
    const tabs = (await open(next).tabs()).map((tab) => normalize(tab.title))
    const missing = Object.values(CHECK_INS).find(({ tab }) => !tabs.includes(normalize(tab)))
    if (missing) throw new HealthError(`La hoja no tiene la pestaña «${missing.tab}».`)
    await keep(next)
  }

  const disconnect = async () => {
    const current = await load()
    await rm(file, { force: true })
    saved = null
    store = undefined
    // Aunque Google no responda, aquí ya no queda nada.
    if (current?.refreshToken) await revokePermission(current.refreshToken).catch(console.error)
  }

  const handle = <Args extends unknown[], Value>(
    name: string,
    action: (...args: Args) => Promise<Value>
  ) => {
    ipcMain.handle(`health:${name}`, async (_event, ...args): Promise<HealthResult<Value>> => {
      try {
        return { ok: true, value: await action(...(args as Args)) }
      } catch (error) {
        if (!(error instanceof HealthError)) {
          console.error(error)
          // fetch falla así sin conexión, y con TimeoutError si tarda demasiado.
          const offline =
            error instanceof TypeError || (error as Error | null)?.name === 'TimeoutError'
          return {
            ok: false,
            code: 'other',
            message: offline
              ? 'No hay conexión con Google. Comprueba tu conexión a internet.'
              : 'Ha fallado algo al leer la hoja. Inténtalo de nuevo.'
          }
        }
        if (error.code === 'disconnected' && saved?.refreshToken) {
          await keep({ ...saved, refreshToken: null }).catch(console.error)
        }
        return { ok: false, code: error.code, message: error.message }
      }
    })
  }

  handle('status', async (): Promise<HealthStatus> => {
    const current = await load()
    if (!current) return 'new'
    return current.refreshToken ? 'connected' : 'expired'
  })
  handle('connect', connect)
  handle('disconnect', disconnect)
  handle('check-ins', async (): Promise<CheckIns> => {
    const weeks = await (await getStore()).checkIns()
    return { since: saved!.since, weeks }
  })
  handle('training', async (tab?: string) => (await getStore()).training(tab))
  handle('recent-training', async () => (await getStore()).recentTraining())
  handle('food', async () => (await getStore()).food())
  handle('save-check-in', async (kind: CheckInKind, writes: CellWrite[]) =>
    (await getStore()).saveCheckIn(kind, writesSchema.parse(writes))
  )
  handle('save-training', async (tab: string, writes: CellWrite[]) =>
    (await getStore()).saveTraining(tab, writesSchema.parse(writes))
  )
  handle('add-training-week', async () => (await getStore()).addTrainingWeek())
}
