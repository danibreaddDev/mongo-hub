import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { HealthError } from '@shared/health'
import { z } from 'zod'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets'
const CONSENT_TIMEOUT = 5 * 60_000

export interface GoogleClient {
  clientId: string
  clientSecret: string
}

const tokenSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_token: z.string().optional(),
  scope: z.string().optional()
})
type Token = z.output<typeof tokenSchema>

async function requestToken(client: GoogleClient, params: Record<string, string>): Promise<Token> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      ...params
    }),
    signal: AbortSignal.timeout(20_000)
  })
  if (response.ok) return tokenSchema.parse(await response.json())
  const { error } = (await response.json().catch(() => ({}))) as { error?: string }
  if (error === 'invalid_grant') {
    throw new HealthError('El permiso de Google ha caducado. Vuelve a conectar.', 'disconnected')
  }
  if (error === 'invalid_client') {
    throw new HealthError('Google no reconoce el ID o el secreto de cliente. Revísalos.')
  }
  throw new HealthError(`Google no ha dado acceso (${error ?? response.status}).`)
}

const page = (message: string) =>
  `<!doctype html><html lang="es"><meta charset="utf-8"><title>Mongo Hub</title>` +
  `<body style="font:18px system-ui;padding:15vh 10vw"><p>${message}</p></body></html>`

let cancelPrevious: (() => void) | undefined

/**
 * Pide permiso en el navegador y devuelve la autorización que permite renovar el acceso.
 * Google responde a un servidor que solo escucha en este equipo y mientras dura la petición.
 */
export async function askPermission(
  client: GoogleClient,
  openBrowser: (url: string) => Promise<void>
): Promise<string> {
  cancelPrevious?.()
  const verifier = randomBytes(48).toString('base64url')
  const state = randomBytes(24).toString('base64url')
  const server = createServer()
  let timer: NodeJS.Timeout | undefined

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    const answer = new Promise<string>((resolve, reject) => {
      cancelPrevious = () => reject(new HealthError('Se ha empezado otra conexión.'))
      timer = setTimeout(
        () => reject(new HealthError('No has dado permiso a tiempo. Inténtalo de nuevo.')),
        CONSENT_TIMEOUT
      )
      server.on('request', (request, response) => {
        const { searchParams } = new URL(request.url ?? '/', redirectUri)
        // El navegador también pide el icono, y otra página podría llamar aquí.
        if (searchParams.get('state') !== state) {
          response.writeHead(404).end()
          return
        }
        const code = searchParams.get('code')
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' })
        response.end(
          page(code ? 'Ya puedes volver a Mongo Hub.' : 'No se ha dado permiso. Vuelve a Mongo Hub.')
        )
        if (code) resolve(code)
        else reject(new HealthError('No has dado permiso en Google.'))
      })
    })
    // Si falla antes de esperarla, no debe quedar como un error sin tratar.
    answer.catch(() => {})

    await openBrowser(
      `${AUTH_URL}?${new URLSearchParams({
        client_id: client.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: SCOPE,
        state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        // Sin esto, Google no deja renovar el acceso al reconectar.
        access_type: 'offline',
        prompt: 'consent'
      })}`
    )

    const token = await requestToken(client, {
      grant_type: 'authorization_code',
      code: await answer,
      code_verifier: verifier,
      redirect_uri: redirectUri
    })
    if (!token.refresh_token || !token.scope?.split(' ').includes(SCOPE)) {
      throw new HealthError('Falta el permiso para las hojas de cálculo. Márcalo al conectar.')
    }
    return token.refresh_token
  } finally {
    clearTimeout(timer)
    cancelPrevious = undefined
    server.close()
  }
}

/** Devuelve un acceso válido, y lo renueva cuando está a punto de caducar. */
export function createAccess(client: GoogleClient, refreshToken: string): () => Promise<string> {
  let current: { token: Promise<string>; expires: number } | undefined
  return () => {
    if (!current || Date.now() > current.expires) {
      const next = {
        expires: Infinity,
        token: requestToken(client, {
          grant_type: 'refresh_token',
          refresh_token: refreshToken
        }).then(
          (token) => {
            next.expires = Date.now() + (token.expires_in - 60) * 1000
            return token.access_token
          },
          (error: unknown) => {
            if (current === next) current = undefined
            throw error
          }
        )
      }
      current = next
    }
    return current.token
  }
}

export async function revokePermission(refreshToken: string): Promise<void> {
  await fetch(REVOKE_URL, {
    method: 'POST',
    body: new URLSearchParams({ token: refreshToken }),
    signal: AbortSignal.timeout(10_000)
  })
}
