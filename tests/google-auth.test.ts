import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askPermission, createAccess } from '../src/main/google-auth'

const client = { clientId: 'cliente', clientSecret: 'secreto' }
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets'
const realFetch = globalThis.fetch

/** Sustituye a Google; las peticiones a este equipo sí se hacen. */
function mockGoogle(answer: (body: URLSearchParams) => { status?: number; json: object }) {
  const bodies: URLSearchParams[] = []
  vi.stubGlobal('fetch', async (url: string, init: { body: URLSearchParams }) => {
    expect(url).toBe('https://oauth2.googleapis.com/token')
    bodies.push(init.body)
    const { status = 200, json } = answer(init.body)
    return Response.json(json, { status })
  })
  return bodies
}

afterEach(() => vi.unstubAllGlobals())

describe('permiso de Google', () => {
  it('cambia el código por la autorización y comprueba quién responde', async () => {
    const bodies = mockGoogle(() => ({
      json: { access_token: 'a', expires_in: 3600, refresh_token: 'renovar', scope: SCOPE }
    }))
    let challenge: string | null = null
    const token = await askPermission(client, async (link) => {
      const { searchParams } = new URL(link)
      challenge = searchParams.get('code_challenge')
      const redirect = searchParams.get('redirect_uri')!
      expect(redirect).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
      // Una respuesta que no es de esta petición se ignora.
      expect((await realFetch(`${redirect}/?code=falso&state=otro`)).status).toBe(404)
      const state = searchParams.get('state')!
      await realFetch(`${redirect}/?${new URLSearchParams({ code: 'bueno', state })}`)
    })
    expect(token).toBe('renovar')
    expect(bodies[0]!.get('code')).toBe('bueno')
    const verifier = bodies[0]!.get('code_verifier')!
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(challenge)
  })

  it('avisa si no se da permiso', async () => {
    mockGoogle(() => ({ json: {} }))
    const denied = askPermission(client, async (link) => {
      const { searchParams } = new URL(link)
      const state = searchParams.get('state')!
      await realFetch(
        `${searchParams.get('redirect_uri')}/?${new URLSearchParams({ error: 'access_denied', state })}`
      )
    })
    await expect(denied).rejects.toThrow('No has dado permiso')
  })

  it('reutiliza el acceso hasta que caduca', async () => {
    const bodies = mockGoogle(() => ({ json: { access_token: 'a', expires_in: 3600 } }))
    const access = createAccess(client, 'renovar')
    expect(await Promise.all([access(), access()])).toEqual(['a', 'a'])
    expect(bodies).toHaveLength(1)
  })

  it('pide conectar otra vez si Google ya no acepta la autorización', async () => {
    mockGoogle(() => ({ status: 400, json: { error: 'invalid_grant' } }))
    await expect(createAccess(client, 'viejo')()).rejects.toMatchObject({ code: 'disconnected' })
  })
})
