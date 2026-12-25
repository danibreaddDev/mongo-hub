import { createClient } from '@supabase/supabase-js'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const key: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** null si no hay .env: la app funciona solo con los datos de este equipo. */
export const supabase =
  url && key ? createClient(url, key, { auth: { detectSessionInUrl: false } }) : null
