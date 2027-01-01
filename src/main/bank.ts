import { randomBytes } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  BANKS,
  BankError,
  isBank,
  type BankId,
  type BankReader,
  type BankResult
} from '@shared/bank'
import { later, localDate, shiftDay } from '@shared/event-dates'
import { isoDate } from '@shared/fields'
import type { BankMovementInput } from '@shared/money'
import { app, ipcMain, safeStorage, shell } from 'electron'
import { z } from 'zod'
import {
  authorizationUrl,
  checkPrivateKey,
  closeSession,
  codeFrom,
  openSession,
  readApplication,
  readBalance,
  readTransactions,
  toMovements
} from './enable-banking'

/** Los bancos suelen permitir cuatro consultas al día sin la persona delante. */
const READ_EVERY = 6.5 * 60 * 60 * 1000
/** Días que se vuelven a leer, por si el banco contabiliza algo con retraso. */
const OVERLAP = 10

const savedSchema = z.object({
  applicationId: z.string(),
  privateKey: z.string(),
  redirectUrl: z.string(),
  connections: z.array(
    z.object({
      bank: z.custom<BankId>((value) => typeof value === 'string' && isBank(value)),
      sessionId: z.string(),
      accounts: z.array(
        z.object({
          uid: z.string(),
          hash: z.string(),
          ending: z.string(),
          balance: z.number().nullable().default(null)
        })
      ),
      validUntil: z.string(),
      /** Primer día que se lee. */
      since: z.string(),
      syncedAt: z.string().nullable(),
      expired: z.boolean()
    })
  )
})
type Saved = z.output<typeof savedSchema>

const setupSchema = z.object({
  applicationId: z.string().trim().min(1),
  privateKey: z.string().max(20_000)
})

/** Lo que se puede contar de un error. */
function explain(error: unknown): string {
  if (error instanceof BankError) return error.message
  console.error(error)
  // fetch falla así sin conexión, y con TimeoutError si tarda demasiado.
  const offline = error instanceof TypeError || (error as Error | null)?.name === 'TimeoutError'
  return offline
    ? 'No hay conexión con Enable Banking. Comprueba tu conexión a internet.'
    : 'Ha fallado algo al conectar con el banco. Inténtalo de nuevo.'
}

/** La clave y los permisos se guardan cifrados en este equipo y no se envían a las pantallas. */
export function registerBankModule(): void {
  const file = join(app.getPath('userData'), 'bank.bin')
  let saved: Saved | null | undefined
  let pending: { bank: BankId; state: string } | undefined

  const load = async (): Promise<Saved | null> => {
    if (saved !== undefined) return saved
    try {
      const { result } = await safeStorage.decryptStringAsync(await readFile(file))
      saved = savedSchema.parse(JSON.parse(result))
    } catch (error) {
      // Sin archivo es que nunca se ha configurado; si no se puede leer, hay que hacerlo otra vez.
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
  }

  const configured = async (): Promise<Saved> => {
    const current = await load()
    if (!current) throw new BankError('Falta el ID de la aplicación y su clave.')
    return current
  }

  const change = async (bank: BankId, fields: Partial<Saved['connections'][number]>) => {
    const current = await configured()
    await keep({
      ...current,
      connections: current.connections.map((item) =>
        item.bank === bank ? { ...item, ...fields } : item
      )
    })
  }

  const reader: BankReader = {
    async status() {
      const current = await load()
      return {
        configured: current !== null,
        connections: (current?.connections ?? []).map((item) => ({
          bank: item.bank,
          accounts: item.accounts.map(({ ending, balance }) => ({ ending, balance })),
          validUntil: item.validUntil,
          syncedAt: item.syncedAt,
          expired: item.expired || Date.parse(item.validUntil) <= Date.now()
        }))
      }
    },

    async setup(input) {
      const target = setupSchema.parse(input)
      checkPrivateKey(target.privateKey)
      const redirectUrl = await readApplication(target)
      const current = await load()
      // Los permisos son de la aplicación con la que se dieron.
      const connections =
        current?.applicationId === target.applicationId ? current.connections : []
      await keep({ ...target, redirectUrl, connections })
    },

    async start(bank) {
      if (!isBank(bank)) throw new BankError('Ese banco no se puede conectar.')
      const current = await configured()
      const state = randomBytes(24).toString('base64url')
      const url = await authorizationUrl(current, BANKS[bank], current.redirectUrl, state)
      pending = { bank, state }
      await shell.openExternal(url)
    },

    async finish(address, since) {
      if (!pending) throw new BankError('Abre antes el banco para dar permiso.')
      const { bank, state } = pending
      const from = isoDate.parse(since)
      const current = await configured()
      const session = await openSession(current, codeFrom(String(address), state))
      pending = undefined
      const accounts = session.accounts.map((account) => ({ ...account, balance: null }))
      await keep({
        ...current,
        connections: [
          ...current.connections.filter((item) => item.bank !== bank),
          { bank, ...session, accounts, since: from, syncedAt: null, expired: false }
        ]
      })
    },

    async read(force) {
      const current = await load()
      const movements: BankMovementInput[] = []
      const failures: string[] = []
      for (const { bank, accounts, since, syncedAt, expired } of current?.connections ?? []) {
        const last = syncedAt ? Date.parse(syncedAt) : 0
        if (expired || (!force && Date.now() - last < READ_EVERY)) continue
        const from = syncedAt ? later(since, shiftDay(localDate(new Date(last)), -OVERLAP)) : since
        const found: BankMovementInput[] = []
        const updated: typeof accounts = []
        try {
          for (const account of accounts) {
            const { uid, hash } = account
            found.push(...toMovements(await readTransactions(current!, uid, from), bank, hash))
            // Sin saldo, los movimientos entran igual.
            const balance = await readBalance(current!, uid).catch((error: unknown) => {
              console.error(error)
              return null
            })
            updated.push({ ...account, balance })
          }
        } catch (error) {
          if (error instanceof BankError && error.expired) await change(bank, { expired: true })
          // Los demás bancos se leen igual.
          failures.push(`${BANKS[bank].label}: ${explain(error)}`)
          continue
        }
        movements.push(...found)
        await change(bank, { accounts: updated, syncedAt: new Date().toISOString() })
      }
      return { movements, failure: failures.join(' ') || null }
    },

    async disconnect(bank) {
      const current = await configured()
      const connection = current.connections.find((item) => item.bank === bank)
      const connections = current.connections.filter((item) => item.bank !== bank)
      if (connections.length > 0) await keep({ ...current, connections })
      else {
        // Sin bancos no hace falta conservar la clave.
        await rm(file, { force: true })
        saved = null
      }
      // Aunque no responda, aquí ya no queda nada.
      if (connection) await closeSession(current, connection.sessionId).catch(console.error)
    }
  }

  const handle = (name: keyof BankReader) => {
    const action = reader[name] as (...args: unknown[]) => Promise<unknown>
    ipcMain.handle(`bank:${name}`, async (_event, ...args): Promise<BankResult<unknown>> => {
      try {
        return { ok: true, value: await action(...args) }
      } catch (error) {
        return { ok: false, message: explain(error) }
      }
    })
  }
  for (const name of Object.keys(reader)) handle(name as keyof BankReader)
}
