import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { totalBalance } from '@shared/bank'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  authorizationUrl,
  checkPrivateKey,
  codeFrom,
  createToken,
  openSession,
  readApplication,
  readBalance,
  readTransactions,
  toMovements,
  type RawTransaction
} from '../src/main/enable-banking'

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
})
const app = { applicationId: 'app', privateKey }
const bank = { name: 'Cajamar Caja Rural', country: 'ES' }

interface Call {
  method: string
  url: URL
  body: Record<string, unknown> | undefined
}

/** Sustituye a Enable Banking y guarda las peticiones. */
function mockApi(answer: (call: Call) => { status?: number; json: object }): Call[] {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (link: string, init: RequestInit) => {
    const url = new URL(link)
    expect(url.origin).toBe('https://api.enablebanking.com')
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    const call = { method: init.method!, url, body }
    calls.push(call)
    const { status = 200, json } = answer(call)
    return Response.json(json, { status })
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const raw = (fields: Partial<RawTransaction> = {}): RawTransaction => ({
  entry_reference: 'ref',
  transaction_amount: { currency: 'EUR', amount: '12.50' },
  credit_debit_indicator: 'DBIT',
  status: 'BOOK',
  booking_date: '2027-01-04',
  remittance_information: ['COMPRA  TIENDA'],
  ...fields
})

describe('Enable Banking', () => {
  it('firma cada petición con la clave de la aplicación', () => {
    const [header, body, signature] = createToken(app, 1_800_000_000_000).split('.')
    const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())
    expect(decode(header!)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app' })
    expect(decode(body!)).toEqual({
      iss: 'enablebanking.com',
      aud: 'api.enablebanking.com',
      iat: 1_800_000_000,
      exp: 1_800_000_300
    })
    expect(
      verify(
        'RSA-SHA256',
        Buffer.from(`${header}.${body}`),
        createPublicKey(privateKey),
        Buffer.from(signature!, 'base64url')
      )
    ).toBe(true)
  })

  it('solo acepta una clave RSA', () => {
    expect(() => checkPrivateKey(privateKey)).not.toThrow()
    expect(() => checkPrivateKey('hola')).toThrow('no es la clave')
    const curve = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey
    const other = curve.export({ type: 'pkcs8', format: 'pem' }).toString()
    expect(() => checkPrivateKey(other)).toThrow('no es la clave')
  })

  it('avisa si la aplicación es de pruebas o no está activa', async () => {
    const application = { environment: 'PRODUCTION', active: true, redirect_urls: ['https://a/b'] }
    mockApi(() => ({ json: application }))
    expect(await readApplication(app)).toBe('https://a/b')
    mockApi(() => ({ json: { ...application, environment: 'SANDBOX' } }))
    await expect(readApplication(app)).rejects.toThrow('de pruebas')
    mockApi(() => ({ json: { ...application, active: false } }))
    await expect(readApplication(app)).rejects.toThrow('no está activa')
    mockApi(() => ({ status: 401, json: {} }))
    await expect(readApplication(app)).rejects.toThrow('no reconoce')
  })

  it('pide permiso solo de lectura y sin pasarse del plazo del banco', async () => {
    const now = Date.parse('2027-01-01T00:00:00Z')
    const url = 'https://auth.enablebanking.com/ais/start?sessionid=1'
    const calls = mockApi(({ url: { pathname } }) => ({
      json:
        pathname === '/aspsps'
          ? { aspsps: [{ ...bank, maximum_consent_validity: 90 * 24 * 3600 }] }
          : { url }
    }))
    expect(await authorizationUrl(app, bank, 'https://localhost/x', 'estado', now)).toBe(url)
    expect(calls.map(({ method, url: { pathname } }) => `${method} ${pathname}`)).toEqual([
      'GET /aspsps',
      'POST /auth'
    ])
    expect(calls[1]!.body).toEqual({
      access: {
        balances: true,
        transactions: true,
        transactions_extended_history: false,
        valid_until: '2027-03-31T23:59:00.000Z'
      },
      aspsp: bank,
      psu_type: 'personal',
      language: 'es',
      redirect_url: 'https://localhost/x',
      state: 'estado'
    })
  })

  it('no abre una dirección que no sea de Enable Banking', async () => {
    for (const url of ['https://otraenablebanking.com/', 'http://auth.enablebanking.com/']) {
      mockApi(({ url: { pathname } }) => ({
        json:
          pathname === '/aspsps'
            ? { aspsps: [{ ...bank, maximum_consent_validity: 1000 }] }
            : { url }
      }))
      await expect(authorizationUrl(app, bank, 'https://a', 's')).rejects.toThrow('no es suya')
    }
  })

  it('no usa los pagos de la API', async () => {
    const source = await readFile('src/main/enable-banking.ts', 'utf8')
    expect(source).not.toMatch(/\/payments|PIS\b/)
  })

  it('saca el código de la dirección y comprueba que es de esta conexión', () => {
    expect(codeFrom(' https://localhost/x?state=s&code=c ', 's')).toBe('c')
    expect(() => codeFrom('https://localhost/x?state=otro&code=c', 's')).toThrow('no es de esta')
    expect(() => codeFrom('https://localhost/x?state=s&error=access_denied', 's')).toThrow('permiso')
    expect(() => codeFrom('hola', 's')).toThrow('entera')
  })

  it('guarda de cada cuenta solo las últimas cifras', async () => {
    mockApi(() => ({
      json: {
        session_id: 'sesion',
        accounts: [
          { uid: 'u', identification_hash: 'h', account_id: { iban: 'ES0000000000000000001234' } },
          { uid: null, identification_hash: 'bloqueada' }
        ],
        access: { valid_until: '2027-06-01T00:00:00Z' }
      }
    }))
    expect(await openSession(app, 'c')).toEqual({
      sessionId: 'sesion',
      validUntil: '2027-06-01T00:00:00Z',
      accounts: [{ uid: 'u', hash: 'h', ending: '1234' }]
    })
  })

  it('lee todas las páginas', async () => {
    const calls = mockApi(({ url }) => ({
      json: url.searchParams.has('continuation_key')
        ? { transactions: [raw({ entry_reference: 'b' })] }
        : { transactions: [raw()], continuation_key: 'más' }
    }))
    expect(await readTransactions(app, 'u', '2027-01-01')).toHaveLength(2)
    expect(calls.map(({ url }) => url.searchParams.get('date_from'))).toEqual([
      '2027-01-01',
      '2027-01-01'
    ])
  })

  it('lee el saldo contable en euros y, si no hay, el disponible', async () => {
    const balance = (balance_type: string, amount: string, currency = 'EUR') => ({
      balance_type,
      balance_amount: { amount, currency }
    })
    const answer = (...balances: object[]) => mockApi(() => ({ json: { balances } }))
    const calls = answer(balance('CLAV', '900'), balance('CLBD', '5', 'USD'), balance('CLBD', '400.25'))
    expect(await readBalance(app, 'u')).toBe(400.25)
    expect(calls.map(({ method, url }) => `${method} ${url.pathname}`)).toEqual([
      'GET /accounts/u/balances'
    ])
    answer(balance('OPBD', '1'), balance('ITAV', '-20.5'))
    expect(await readBalance(app, 'u')).toBe(-20.5)
    answer(balance('OPBD', '1'))
    expect(await readBalance(app, 'u')).toBeNull()
  })

  it('suma el saldo de las cuentas solo si se sabe el de todas', () => {
    const account = (balance: number | null) => ({ ending: '', balance })
    expect(totalBalance([account(0.1), account(0.2)])).toBe(0.3)
    expect(totalBalance([account(5), account(null)])).toBeNull()
    expect(totalBalance([])).toBeNull()
  })

  it('distingue un permiso caducado de un límite de consultas', async () => {
    mockApi(() => ({ status: 401, json: { error: 'EXPIRED_SESSION' } }))
    await expect(readTransactions(app, 'u', '2027-01-01')).rejects.toMatchObject({ expired: true })
    mockApi(() => ({ status: 429, json: { error: 'ASPSP_RATE_LIMIT_EXCEEDED' } }))
    await expect(readTransactions(app, 'u', '2027-01-01')).rejects.toMatchObject({
      expired: false,
      message: expect.stringContaining('más veces por hoy')
    })
  })

  it('convierte los movimientos y deja fuera los pendientes y otras monedas', () => {
    const movements = toMovements(
      [
        raw({ transaction_date: '2027-01-02' }),
        raw({
          credit_debit_indicator: 'CRDT',
          debtor: { name: 'Ana' },
          remittance_information: ['BIZUM']
        }),
        raw({ status: 'PDNG' }),
        raw({ transaction_amount: { currency: 'USD', amount: '5' } })
      ],
      'cajamar',
      'h'
    )
    expect(movements).toMatchObject([
      { type: 'expense', amount: 12.5, concept: 'COMPRA TIENDA', date: '2027-01-02' },
      { type: 'income', amount: 12.5, concept: 'Ana BIZUM', date: '2027-01-04' }
    ])
  })

  it('identifica igual un movimiento en otra lectura, aunque el banco repita referencias', () => {
    const references = (list: RawTransaction[]) =>
      toMovements(list, 'cajamar', 'h').map(({ reference }) => reference)
    const same = raw({ entry_reference: null })
    const day = [same, same, raw({ entry_reference: '0000' })]
    const before = raw({ entry_reference: '0000', booking_date: '2027-01-02' })
    const all = references([...day, before])
    expect(new Set(all).size).toBe(4)
    // En la siguiente lectura ya no está el día anterior.
    expect(references(day)).toEqual(all.slice(0, 3))
  })
})
