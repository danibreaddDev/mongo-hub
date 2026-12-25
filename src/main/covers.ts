import { setTimeout as sleep } from 'node:timers/promises'
import type { CoverResult } from '@shared/music'
import { z } from 'zod'

const SEARCH_URL = 'https://musicbrainz.org/ws/2/release-group/'
// MusicBrainz pide que cada aplicación se identifique y como mucho una petición por segundo.
const HEADERS = { 'User-Agent': 'DesktopMusicCollection/1.0', Accept: 'application/json' }
const MIN_INTERVAL_MS = 1100
// En horas de carga rechaza más de la mitad de las búsquedas.
const MAX_ATTEMPTS = 10

const responseSchema = z.object({
  'release-groups': z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      'first-release-date': z.string().optional(),
      'artist-credit': z
        .array(z.object({ name: z.string(), joinphrase: z.string().optional() }))
        .default([])
    })
  )
})

const escapeQuery = (text: string): string => text.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, '\\$&')

let nextRequestAt = 0

/** Espera su turno y reintenta cuando el servidor está saturado (503). */
async function request(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const wait = nextRequestAt - Date.now()
    nextRequestAt = Math.max(nextRequestAt, Date.now()) + MIN_INTERVAL_MS
    if (wait > 0) await sleep(wait)
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15_000) })
    if (response.ok) return response
    if (response.status !== 503 || attempt === MAX_ATTEMPTS) {
      throw new Error(`MusicBrainz ha respondido ${response.status}`)
    }
  }
}

async function query(text: string): Promise<CoverResult[]> {
  const params = new URLSearchParams({ query: text, fmt: 'json', limit: '12' })
  const response = await request(`${SEARCH_URL}?${params}`)

  return responseSchema.parse(await response.json())['release-groups'].map((group) => {
    const image = `https://coverartarchive.org/release-group/${group.id}/front`
    return {
      id: group.id,
      title: group.title,
      artist: group['artist-credit'].map((part) => part.name + (part.joinphrase ?? '')).join(''),
      year: group['first-release-date']?.slice(0, 4) || null,
      thumbnailUrl: `${image}-250`,
      coverUrl: `${image}-500`
    }
  })
}

/** Busca discos por título y artista. No todos los resultados tienen imagen. */
export async function searchCovers(title: string, artist: string): Promise<CoverResult[]> {
  const [album, by] = [escapeQuery(title), escapeQuery(artist)]
  const exact = await query(`releasegroup:"${album}" AND artist:"${by}"`)
  if (exact.length > 0) return exact

  // Sin coincidencias exactas, admite erratas y títulos incompletos.
  return query(`releasegroup:(${album}) AND artist:(${by})`)
}
