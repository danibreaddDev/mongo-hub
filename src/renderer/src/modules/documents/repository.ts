import {
  healthCardSchema,
  identitySchema,
  recordSchema,
  vehicleSchema,
  type DocumentsRepository
} from '@shared/documents'
import type { Vault } from '@shared/vault'
import { supabase } from '../../session/supabase'
import { createSupabaseStore } from '../../session/supabase-store'
import { createVault } from './vault'

/** Único punto de acceso a los datos: Supabase si está configurado; si no, local. */
export const documentsRepository: DocumentsRepository = supabase
  ? {
      identities: createSupabaseStore(supabase, 'documents_identities', identitySchema),
      healthCards: createSupabaseStore(supabase, 'documents_health_cards', healthCardSchema),
      vehicles: createSupabaseStore(supabase, 'documents_vehicles', vehicleSchema),
      records: createSupabaseStore(supabase, 'documents_records', recordSchema)
    }
  : window.hub.documents

/** null sin Supabase: se abre con la contraseña de la cuenta. */
export const vault: Vault | null = supabase ? createVault(supabase) : null

/** Los archivos están siempre en este equipo, también con Supabase. */
export const { documentFiles, copySecret } = window.hub
