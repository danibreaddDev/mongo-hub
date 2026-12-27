import { z } from 'zod'
import { optionalText, requiredText } from './fields'
import type { CollectionStore, Stored } from './store'

/** Una contraseña guardada, ya descifrada. */
export const vaultEntrySchema = z.object({
  name: requiredText('Escribe el nombre del sitio o servicio'),
  username: optionalText(),
  /** Tal cual: los espacios también cuentan. */
  password: z.string().min(1, 'Escribe la contraseña').max(1000, 'Máximo 1000 caracteres'),
  url: optionalText(2000),
  notes: optionalText(5000)
})

/** Lo que se guarda de cada contraseña: todos sus campos cifrados juntos. */
export const sealedEntrySchema = z.object({ data: z.string().min(1) })

/** Clave del gestor, cifrada con la contraseña de la cuenta. */
export const vaultKeySchema = z.object({
  salt: z.string(),
  iterations: z.number().int(),
  wrappedKey: z.string()
})

export type VaultEntryInput = z.output<typeof vaultEntrySchema>
export type VaultEntry = VaultEntryInput & Stored
export type WrappedKey = z.output<typeof vaultKeySchema>
export type VaultStore = CollectionStore<VaultEntry, VaultEntryInput>

export type VaultFailure = 'wrong-password' | 'password-changed' | 'wrong-previous'

export class VaultError extends Error {
  constructor(readonly reason: VaultFailure) {
    super(reason)
  }
}

export interface Vault {
  /**
   * Abre el gestor con la contraseña de la cuenta; la primera vez, lo crea.
   * Si la contraseña de la cuenta ha cambiado, hace falta también la anterior.
   */
  unlock(password: string, previousPassword?: string): Promise<VaultStore>
}
