import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { importFile } from '../src/main/import-file'

let root: string
let folder: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mongo-hub-'))
  folder = join(root, 'mad_cool')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const add = (name: string, content: string, size: number | null = content.length) =>
  importFile(folder, { name, size }, async (temporary, safeName) =>
    writeFileSync(join(temporary, safeName), content)
  )

test('crea la carpeta y no copia dos veces lo mismo', async () => {
  expect(await add('a.jpg', 'uno')).toBe(true)
  expect(await add('a.jpg', 'uno')).toBe(false)
  expect(await add('a.jpg', 'uno', null)).toBe(false)
  expect(readdirSync(folder)).toEqual(['a.jpg'])
})

test('nunca sobrescribe un archivo distinto con el mismo nombre', async () => {
  await add('a.jpg', 'uno')
  expect(await add('a.jpg', 'otra')).toBe(true)
  expect(await add('a.jpg', 'otra')).toBe(false)
  expect(readdirSync(folder)).toEqual(['a (2).jpg', 'a.jpg'])
  expect(readFileSync(join(folder, 'a.jpg'), 'utf8')).toBe('uno')
})

test('una copia cortada no deja nada', async () => {
  await expect(add('a.jpg', 'medio', 100)).rejects.toThrow('completa')
  const unplugged = importFile(folder, { name: 'b.jpg', size: 5 }, async () => {
    throw new Error('desconectado')
  })
  await expect(unplugged).rejects.toThrow('desconectado')
  expect(readdirSync(folder)).toEqual([])
})

test('el nombre no puede salirse de la carpeta', async () => {
  await add('..\\..\\x/a:b.jpg', 'uno')
  expect(readdirSync(root)).toEqual(['mad_cool'])
  expect(readdirSync(folder)).toEqual(['.._.._x_a_b.jpg'])
})
