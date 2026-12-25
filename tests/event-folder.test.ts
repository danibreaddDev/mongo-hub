import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { parseRange, readEventFolder, resolveMediaUrl } from '../src/main/event-folder'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mongo-hub-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const add = (...path: string[]) => {
  mkdirSync(join(root, ...path.slice(0, -1)), { recursive: true })
  writeFileSync(join(root, ...path), 'x')
}

test('encuentra la carpeta aunque cambien mayúsculas, tildes o separadores', async () => {
  add('Rosalía - Motomami', 'foto 10.JPG')
  add('Rosalía - Motomami', 'foto 2.jpg')
  add('Rosalía - Motomami', 'vídeos', 'bis #1.mp4')
  add('Rosalía - Motomami', 'movil.heic')
  add('Rosalía - Motomami', 'original.dng')
  add('Rosalía - Motomami', 'notas.txt')

  const folder = await readEventFolder(root, 'rosalia: motomami', '2026-07-01')
  expect(folder).toMatchObject({ path: join(root, 'Rosalía - Motomami'), exists: true, unsupported: 1 })
  expect(folder.items.map((item) => item.kind)).toEqual(['image', 'image', 'image', 'video'])
  expect(folder.items.map((item) => resolveMediaUrl(root, item.url))).toEqual(
    ['foto 2.jpg', 'foto 10.JPG', 'movil.heic', join('vídeos', 'bis #1.mp4')].map((file) =>
      join(root, 'Rosalía - Motomami', file)
    )
  )
})

test('la carpeta con el año distingue las ediciones de un festival', async () => {
  add('mad_cool', 'a.jpg')
  add('mad_cool_2025', 'b.jpg')
  expect((await readEventFolder(root, 'Mad Cool', '2025-07-10')).path).toBe(join(root, 'mad_cool_2025'))
  expect((await readEventFolder(root, 'Mad Cool', '2026-07-10')).path).toBe(join(root, 'mad_cool'))
})

test('si no hay carpeta, indica cuál crear', async () => {
  const missing = { path: join(root, 'cafe_quijano'), exists: false, items: [], unsupported: 0 }
  expect(await readEventFolder(root, 'Café Quijano', '2026-01-01')).toEqual(missing)
  expect(await readEventFolder(join(root, 'no-existe'), '¿?', '2026-01-01')).toMatchObject({ exists: false })
})

test('no sirve nada de fuera de la carpeta ni otros tipos de archivo', () => {
  for (const path of ['..%5Cfuera.jpg', '..%5C..%5Cfuera.jpg', 'C:%5Cfuera.jpg', 'a/notas.txt', '%']) {
    expect(resolveMediaUrl(root, `hub-media://events/${path}`)).toBeNull()
  }
})

test('interpreta los tramos que pide el reproductor', () => {
  expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 })
  expect(parseRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 })
  expect(parseRange('bytes=-5', 100)).toEqual({ start: 95, end: 99 })
  expect(parseRange('bytes=100-', 100)).toBeNull()
  expect(parseRange('otra cosa', 100)).toBeNull()
})
