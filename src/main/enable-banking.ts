import { createHash, createPrivateKey, sign } from 'node:crypto'
import { BankError } from '@shared/bank'
import type { BankMovementInput } from '@shared/money'
import { z } from 'zod'

/*
 * Cliente de Enable Banking (https://enablebanking.com/docs/api/reference/) para leer cuentas.
 * Solo pide permiso de consulta; los pagos de su API no se usan a propósito.
 */
const API = 'https://api.enablebanking.com'
const DAY = 24 * 60 * 60 * 1000
const MAX_PAGES = 50

export interface BankApp {
  applicationId: string
  privateKey: string
}

const applicationSchema = z.object({
  environment: z.string(),
  active: z.boolean(),
  redirect_urls: z.array(z.string())
})
const banksSchema = z.object({
  aspsps: z.array(
    z.object({ name: z.string(), country: z.string(), maximum_consent_validity: z.number() })
  )
})
const authorizationSchema = z.object({ url: z.string() })
const sessionSchema = z.object({
  session_id: z.string(),
  accounts: z.array(
    z.object({
      uid: z.string().nullish(),
      identification_hash: z.string(),
      currency: z.string().nullish(),
      account_id: z.object({ iban: z.string().nullish() }).nullish()
    })
  ),
  access: z.object({ valid_until: z.string() })
})
const party = z.object({ name: z.string().nullish() }).nullish()
const transactionSchema = z.object({
  entry_reference: z.string().nullish(),
  transaction_amount: z.object({ currency: z.string(), amount: z.string() }),
  credit_debit_indicator: z.enum(['CRDT', 'DBIT']),
  status: z.string(),
  booking_date: z.string().nullish(),
  transaction_date: z.string().nullish(),
  value_date: z.string().nullish(),
  creditor: party,
  debtor: party,
  remittance_information: z.array(z.string()).nullish(),
  bank_transaction_code: z.object({ description: z.string().nullish() }).nullish()
})
const pageSchema = z.object({
  transactions: z.array(transactionSchema),
  continuation_key: z.string().nullish()
})
const balancesSchema = z.object({
  balances: z.array(
    z.object({
      balance_amount: z.object({ currency: z.string(), amount: z.string() }),
      balance_type: z.string()
    })
  )
})
export type RawTransaction = z.output<typeof transactionSchema>

const encode = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url')

/** Cada petición se firma con la clave de la aplicación, que no sale de este equipo. */
export function createToken({ applicationId, privateKey }: BankApp, now = Date.now()): string {
  const iat = Math.floor(now / 1000)
  const content = [
    encode({ typ: 'JWT', alg: 'RS256', kid: applicationId }),
    encode({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + 300 })
  ].join('.')
  return `${content}.${sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url')}`
}

export function checkPrivateKey(text: string): void {
  try {
    if (createPrivateKey(text).asymmetricKeyType === 'rsa') return
  } catch {
    // Se explica abajo.
  }
  throw new BankError('Ese archivo no es la clave de la aplicación. Elige el .pem que se descargó.')
}

const EXPIRED = [
  'EXPIRED_SESSION',
  'REVOKED_SESSION',
  'CLOSED_SESSION',
  'SESSION_DOES_NOT_EXIST',
  'WRONG_SESSION_STATUS'
]
const RATE_LIMIT = 'El banco no deja consultar más veces por hoy. Prueba mañana.'
const MESSAGES: Record<string, string> = {
  ASPSP_RATE_LIMIT_EXCEEDED: RATE_LIMIT,
  ASPSP_TIMEOUT: 'El banco tarda demasiado en responder. Inténtalo más tarde.',
  ASPSP_ERROR: 'El banco ha dado un error. Inténtalo más tarde.',
  NO_ACCOUNTS_ADDED: 'Falta enlazar tu cuenta en el panel de Enable Banking.',
  REDIRECT_URI_NOT_ALLOWED: 'Enable Banking no acepta la dirección de vuelta de la aplicación.',
  EXPIRED_AUTHORIZATION_CODE: 'Esa dirección ya ha caducado. Vuelve a abrir el banco.',
  WRONG_AUTHORIZATION_CODE: 'Esa dirección no es válida. Vuelve a abrir el banco.',
  ALREADY_AUTHORIZED: 'Esa dirección ya se ha usado. Vuelve a abrir el banco.'
}

async function request<Schema extends z.ZodType>(
  app: BankApp,
  path: string,
  schema: Schema,
  init: { method?: 'GET' | 'POST' | 'DELETE'; body?: object } = {}
): Promise<z.output<Schema>> {
  const response = await fetch(`${API}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${createToken(app)}`,
      ...(init.body && { 'Content-Type': 'application/json' })
    },
    body: init.body && JSON.stringify(init.body),
    signal: AbortSignal.timeout(60_000)
  })
  if (response.ok) return schema.parse(await response.json())
  const { error } = (await response.json().catch(() => ({}))) as { error?: string }
  if (error && EXPIRED.includes(error)) {
    throw new BankError('El permiso del banco ha caducado. Vuelve a conectarlo.', true)
  }
  if (error && MESSAGES[error]) throw new BankError(MESSAGES[error])
  if (response.status === 401) {
    throw new BankError('Enable Banking no reconoce el ID o la clave. Revísalos.')
  }
  if (response.status === 429) throw new BankError(RATE_LIMIT)
  throw new BankError(`Enable Banking ha respondido con un error (${error ?? response.status}).`)
}

/** Comprueba la aplicación y devuelve la dirección a la que volverá el navegador. */
export async function readApplication(app: BankApp): Promise<string> {
  const application = await request(app, '/application', applicationSchema)
  if (application.environment !== 'PRODUCTION') {
    throw new BankError('Esa aplicación es de pruebas. Crea una de tipo «Production».')
  }
  if (!application.active) {
    throw new BankError(
      'La aplicación no está activa. En su panel, pulsa «Activate by linking accounts» y enlaza tu cuenta.'
    )
  }
  const redirectUrl = application.redirect_urls[0]
  if (!redirectUrl) throw new BankError('La aplicación no tiene dirección de vuelta.')
  return redirectUrl
}

/** Dirección para dar permiso en el banco, solo de saldos y movimientos. */
export async function authorizationUrl(
  app: BankApp,
  bank: { name: string; country: string },
  redirectUrl: string,
  state: string,
  now = Date.now()
): Promise<string> {
  const { aspsps } = await request(app, `/aspsps?country=${bank.country}`, banksSchema)
  const found = aspsps.find(({ name }) => name === bank.name)
  if (!found) throw new BankError(`Enable Banking no ofrece ahora ${bank.name}.`)
  // Un minuto menos, para no pasarse del máximo del banco.
  const validity = Math.min(found.maximum_consent_validity * 1000, 180 * DAY) - 60_000
  const { url } = await request(app, '/auth', authorizationSchema, {
    method: 'POST',
    body: {
      access: {
        balances: true,
        transactions: true,
        transactions_extended_history: false,
        valid_until: new Date(now + validity).toISOString()
      },
      aspsp: { name: bank.name, country: bank.country },
      psu_type: 'personal',
      language: 'es',
      redirect_url: redirectUrl,
      state
    }
  })
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' || !/(^|\.)enablebanking\.com$/.test(hostname)) {
    throw new BankError('Enable Banking ha dado una dirección que no es suya.')
  }
  return url
}

/** El código de la dirección a la que ha llegado el navegador. */
export function codeFrom(address: string, state: string): string {
  let params: URLSearchParams
  try {
    params = new URL(address.trim()).searchParams
  } catch {
    throw new BankError('Copia la dirección entera, desde https://.')
  }
  if (params.get('state') !== state) {
    throw new BankError('Esa dirección no es de esta conexión. Copia la última que se ha abierto.')
  }
  const code = params.get('code')
  if (!code) throw new BankError('No se ha dado permiso en el banco. Vuelve a abrirlo.')
  return code
}

export interface BankSession {
  sessionId: string
  validUntil: string
  accounts: { uid: string; hash: string; ending: string }[]
}

export async function openSession(app: BankApp, code: string): Promise<BankSession> {
  const session = await request(app, '/sessions', sessionSchema, { method: 'POST', body: { code } })
  // Revolut da una cuenta por moneda y la app solo lleva euros. XXX es «sin moneda concreta».
  const accounts = session.accounts
    .filter(({ currency }) => !currency || currency === 'EUR' || currency === 'XXX')
    .flatMap(({ uid, identification_hash: hash, account_id: id }) =>
      uid ? [{ uid, hash, ending: id?.iban?.slice(-4) ?? '' }] : []
    )
  if (accounts.length === 0) {
    throw new BankError('No ha llegado ninguna cuenta en euros. Enlázala antes en el panel de Enable Banking.')
  }
  return { sessionId: session.session_id, validUntil: session.access.valid_until, accounts }
}

export const closeSession = (app: BankApp, sessionId: string): Promise<unknown> =>
  request(app, `/sessions/${encodeURIComponent(sessionId)}`, z.unknown(), { method: 'DELETE' })

/** Movimientos de una cuenta desde un día, incluido. */
export async function readTransactions(
  app: BankApp,
  uid: string,
  from: string
): Promise<RawTransaction[]> {
  const found: RawTransaction[] = []
  let key: string | null | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({ date_from: from })
    if (key) query.set('continuation_key', key)
    const path = `/accounts/${encodeURIComponent(uid)}/transactions?${query}`
    const answer = await request(app, path, pageSchema)
    found.push(...answer.transactions)
    key = answer.continuation_key
    if (!key) return found
  }
  throw new BankError('El banco ha enviado demasiados movimientos.')
}

/**
 * Tipos de saldo por orden de preferencia: el contable, que es lo que hay en la cuenta, y después el
 * disponible, que puede incluir crédito. Los de apertura o de periodos anteriores no valen.
 */
const BALANCE_TYPES = ['ITBD', 'CLBD', 'XPCD', 'ITAV', 'CLAV', 'VALU', 'INFO', 'OTHR']

/** Saldo de una cuenta en euros, o null si el banco no da ninguno que sirva. */
export async function readBalance(app: BankApp, uid: string): Promise<number | null> {
  const path = `/accounts/${encodeURIComponent(uid)}/balances`
  const { balances } = await request(app, path, balancesSchema)
  const euros = balances.filter(({ balance_amount: { currency } }) => currency === 'EUR')
  for (const type of BALANCE_TYPES) {
    const found = euros.find(({ balance_type }) => balance_type === type)
    const amount = Number(found?.balance_amount.amount)
    if (found && Number.isFinite(amount)) return amount
  }
  return null
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim()

/**
 * Pasa los movimientos del banco a los de la app. Los pendientes se dejan para cuando se
 * contabilicen, porque hasta entonces pueden cambiar. Solo entran los que son en euros.
 */
export function toMovements(
  transactions: RawTransaction[],
  bank: string,
  accountHash: string
): BankMovementInput[] {
  const seen = new Map<string, number>()
  return transactions.flatMap((item): BankMovementInput[] => {
    const booked = item.booking_date ?? item.transaction_date ?? item.value_date
    const amount = Math.round(Math.abs(Number(item.transaction_amount.amount)) * 100) / 100
    if (item.status !== 'BOOK' || !booked || !amount) return []
    if (item.transaction_amount.currency !== 'EUR') return []
    const type = item.credit_debit_indicator === 'CRDT' ? 'income' : 'expense'
    const details = tidy((item.remittance_information ?? []).join(' '))
    const other = tidy((type === 'income' ? item.debtor : item.creditor)?.name ?? '')
    const text = details.toLowerCase().includes(other.toLowerCase())
      ? details
      : tidy(`${other} ${details}`)
    const concept =
      text || tidy(item.bank_transaction_code?.description ?? '') || 'Movimiento sin concepto'
    // Hay bancos que no dan referencia o la repiten: se completa con el resto y, si aún coinciden
    // dos del mismo día, con su orden.
    const own = item.entry_reference || concept
    const hash = createHash('sha256')
      .update(JSON.stringify([accountHash, own, booked, type, amount]))
      .digest('hex')
      .slice(0, 40)
    const order = seen.get(hash) ?? 0
    seen.set(hash, order + 1)
    return [
      {
        reference: `${hash}-${order}`,
        bank,
        type,
        amount,
        concept: concept.slice(0, 200),
        // En los pagos con tarjeta, el día de la compra.
        date: item.transaction_date ?? booked,
        linkedTo: null
      }
    ]
  })
}
