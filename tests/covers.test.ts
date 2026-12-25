import { afterEach, expect, test, vi } from 'vitest'
import { searchCovers } from '../src/main/covers'

afterEach(() => vi.unstubAllGlobals())

const reply = (...groups: object[]) => Response.json({ 'release-groups': groups })

test('convierte los resultados y escapa los símbolos de la búsqueda', async () => {
  const fetch = vi.fn(async (_url: string) =>
    reply({
      id: 'abc',
      title: 'What? "Live"',
      'first-release-date': '2001-03-12',
      'artist-credit': [{ name: 'AC/DC', joinphrase: ' & ' }, { name: 'Otro' }]
    })
  )
  vi.stubGlobal('fetch', fetch)

  expect(await searchCovers('What? "Live"', 'AC/DC')).toEqual([
    {
      id: 'abc',
      title: 'What? "Live"',
      artist: 'AC/DC & Otro',
      year: '2001',
      thumbnailUrl: 'https://coverartarchive.org/release-group/abc/front-250',
      coverUrl: 'https://coverartarchive.org/release-group/abc/front-500'
    }
  ])
  expect(new URL(fetch.mock.calls[0]![0]).searchParams.get('query')).toBe(
    'releasegroup:"What\\? \\"Live\\"" AND artist:"AC\\/DC"'
  )
})

test('sin coincidencias exactas hace una búsqueda más amplia', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply()).mockResolvedValueOnce(reply({ id: 'b', title: 'B' }))
  vi.stubGlobal('fetch', fetch)
  expect(await searchCovers('Discovry', 'Daft Punk')).toMatchObject([{ id: 'b', year: null }])
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('reintenta si MusicBrainz está saturado y avisa de otros fallos', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(reply({ id: 'a', title: 'A' }))
    .mockResolvedValueOnce(new Response('', { status: 400 }))
  vi.stubGlobal('fetch', fetch)
  expect(await searchCovers('A', 'B')).toHaveLength(1)
  await expect(searchCovers('A', 'B')).rejects.toThrow('400')
  expect(fetch).toHaveBeenCalledTimes(3)
})
