import type { WrappedKey } from '@shared/vault'

type Bytes = Uint8Array<ArrayBuffer>

/** Recomendación de OWASP para PBKDF2 con SHA-256. */
const ITERATIONS = 600_000
const IV_LENGTH = 12

const random = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length))

const toBase64 = (bytes: Bytes): string => {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}
const fromBase64 = (text: string): Bytes =>
  Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))

/** AES-GCM con un IV nuevo cada vez, que se guarda delante. También detecta alteraciones. */
async function encrypt(key: CryptoKey, data: Bytes): Promise<string> {
  const iv = random(IV_LENGTH)
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data))
  const result = new Uint8Array(IV_LENGTH + sealed.length)
  result.set(iv)
  result.set(sealed, IV_LENGTH)
  return toBase64(result)
}

async function decrypt(key: CryptoKey, text: string): Promise<Bytes> {
  const bytes = fromBase64(text)
  const iv = bytes.slice(0, IV_LENGTH)
  const data = bytes.slice(IV_LENGTH)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data))
}

async function deriveKey(password: string, salt: Bytes, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

/** Clave al azar que cifra las contraseñas. Así, cambiar la de la cuenta no obliga a recifrarlas. */
export const createVaultKey = (): Bytes => random(32)

export async function wrapKey(vaultKey: Bytes, password: string): Promise<WrappedKey> {
  const salt = random(16)
  const key = await deriveKey(password, salt, ITERATIONS)
  return {
    salt: toBase64(salt),
    iterations: ITERATIONS,
    wrappedKey: await encrypt(key, vaultKey)
  }
}

/** Devuelve null si la contraseña no es la que cifró la clave. */
export async function unwrapKey(saved: WrappedKey, password: string): Promise<Bytes | null> {
  const key = await deriveKey(password, fromBase64(saved.salt), saved.iterations)
  try {
    return await decrypt(key, saved.wrappedKey)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'OperationError') return null
    throw error
  }
}

/** Cifra y descifra objetos con la clave del gestor. */
export async function createSealer(vaultKey: Bytes) {
  const key = await crypto.subtle.importKey('raw', vaultKey, 'AES-GCM', false, [
    'encrypt',
    'decrypt'
  ])
  return {
    seal: (value: unknown): Promise<string> =>
      encrypt(key, new TextEncoder().encode(JSON.stringify(value))),
    open: async (text: string): Promise<unknown> =>
      JSON.parse(new TextDecoder().decode(await decrypt(key, text)))
  }
}

const PASSWORD_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@_'

/** Contraseña al azar, sin caracteres que se confundan (0/O, 1/l/I). */
export function generatePassword(length = 20): string {
  // Se descartan los bytes finales para que todos los caracteres salgan con la misma frecuencia.
  const limit = 256 - (256 % PASSWORD_LETTERS.length)
  let password = ''
  while (password.length < length) {
    for (const byte of random(length)) {
      if (byte < limit && password.length < length) {
        password += PASSWORD_LETTERS[byte % PASSWORD_LETTERS.length]
      }
    }
  }
  return password
}
