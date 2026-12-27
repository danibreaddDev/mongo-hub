import type { SupabaseClient } from '@supabase/supabase-js'
import type { Stored } from '@shared/store'
import {
  sealedEntrySchema,
  VaultError,
  vaultEntrySchema,
  vaultKeySchema,
  type Vault,
  type VaultEntry,
  type VaultStore
} from '@shared/vault'
import { createSupabaseStore } from '../../session/supabase-store'
import { createSealer, createVaultKey, unwrapKey, wrapKey } from './vault-crypto'

/** Gestor de contraseñas. Se cifran y descifran aquí: Supabase solo guarda texto cifrado. */
export function createVault(client: SupabaseClient): Vault {
  const keys = createSupabaseStore(client, 'vault_keys', vaultKeySchema)

  /** Comprueba que es la contraseña con la que se entra en la app. */
  const checkPassword = async (password: string) => {
    const { data } = await client.auth.getSession()
    const email = data.session?.user.email
    if (!email) throw new Error('No hay ninguna sesión iniciada')
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error?.code === 'invalid_credentials') throw new VaultError('wrong-password')
    if (error) throw error
  }

  const openKey = async (password: string, previousPassword?: string) => {
    const [saved] = await keys.list()
    if (!saved) {
      const created = createVaultKey()
      await keys.create(await wrapKey(created, password))
      return created
    }
    const key = await unwrapKey(saved, password)
    if (key) return key
    if (!previousPassword) throw new VaultError('password-changed')
    const recovered = await unwrapKey(saved, previousPassword)
    if (!recovered) throw new VaultError('wrong-previous')
    await keys.update(saved.id, await wrapKey(recovered, password))
    return recovered
  }

  return {
    async unlock(password, previousPassword) {
      await checkPassword(password)
      return createVaultStore(client, await openKey(password, previousPassword))
    }
  }
}

async function createVaultStore(
  client: SupabaseClient,
  key: Uint8Array<ArrayBuffer>
): Promise<VaultStore> {
  const entries = createSupabaseStore(client, 'vault_entries', sealedEntrySchema)
  const { seal, open } = await createSealer(key)

  const toEntry = async ({ data, ...stored }: Stored & { data: string }): Promise<VaultEntry> => ({
    ...vaultEntrySchema.parse(await open(data)),
    ...stored
  })

  return {
    list: async () => Promise.all((await entries.list()).map(toEntry)),
    create: async (input) => toEntry(await entries.create({ data: await seal(input) })),
    update: async (id, input) => toEntry(await entries.update(id, { data: await seal(input) })),
    remove: entries.remove
  }
}
