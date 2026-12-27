import { vaultEntrySchema } from '@shared/vault'
import { expect, test } from 'vitest'
import {
  createSealer,
  createVaultKey,
  generatePassword,
  unwrapKey,
  wrapKey
} from '../src/renderer/src/modules/documents/vault-crypto'

test('la clave solo se abre con su contraseña', async () => {
  const key = createVaultKey()
  const saved = await wrapKey(key, 'contraseña de prueba')
  expect(saved.iterations).toBeGreaterThanOrEqual(600_000)
  expect(await unwrapKey(saved, 'contraseña de prueba')).toEqual(key)
  expect(await unwrapKey(saved, 'Contraseña de prueba')).toBeNull()
})

test('lo cifrado no deja ver nada, cambia cada vez y se recupera igual', async () => {
  const { seal, open } = await createSealer(createVaultKey())
  const entry = { name: 'Correo', username: 'ana', password: ' ñ€ con espacios ', url: null, notes: null }
  const [first, second] = [await seal(entry), await seal(entry)]
  expect(first).not.toBe(second)
  expect(atob(first)).not.toContain('Correo')
  expect(await open(first)).toEqual(entry)
})

test('detecta datos alterados y claves de otro gestor', async () => {
  const mine = await createSealer(createVaultKey())
  const other = await createSealer(createVaultKey())
  const sealed = await mine.seal('secreto')
  await expect(other.open(sealed)).rejects.toThrow()
  const altered = (sealed.startsWith('A') ? 'B' : 'A') + sealed.slice(1)
  await expect(mine.open(altered)).rejects.toThrow()
})

test('no recorta los espacios de la contraseña', () => {
  expect(vaultEntrySchema.parse({ name: ' Correo ', password: ' a b ' })).toMatchObject({
    name: 'Correo',
    password: ' a b '
  })
  expect(vaultEntrySchema.safeParse({ name: 'Correo', password: '' }).success).toBe(false)
})

test('genera contraseñas distintas de la longitud pedida', () => {
  const passwords = Array.from({ length: 50 }, () => generatePassword())
  expect(new Set(passwords).size).toBe(50)
  expect(passwords.every((password) => /^[^\s0O1lI]{20}$/.test(password))).toBe(true)
})
