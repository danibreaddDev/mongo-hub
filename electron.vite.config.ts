import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { loadEnv, type Plugin } from 'vite'

const alias = { '@shared': resolve(__dirname, 'src/shared') }

/** La CSP solo permite conectar con el proyecto configurado en .env. */
function supabaseCsp(mode: string): Plugin {
  const env = loadEnv(mode, __dirname, 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url !== !key) {
    throw new Error('Rellena los dos valores de Supabase en .env, o ninguno')
  }
  // Todo lo que empieza por VITE_ acaba dentro de la app, a la vista de cualquiera.
  if (key && isSecretKey(key)) {
    throw new Error('La clave de .env es secreta: usa la publishable de Supabase')
  }
  return {
    name: 'supabase-csp',
    transformIndexHtml: (html) =>
      url
        ? html.replace(/(connect|media|img)-src 'self'/g, `$& ${new URL(url).origin}`)
        : html
  }
}

function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const payload = key.split('.')[1]
  return !!payload && Buffer.from(payload, 'base64url').toString().includes('service_role')
}

/** Los scripts en línea y el websocket solo hacen falta para la recarga en desarrollo. */
const strictCsp: Plugin = {
  name: 'strict-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html
      .replace("script-src 'self' 'unsafe-inline'", "script-src 'self'")
      .replace(' ws://localhost:*', '')
}

export default defineConfig(({ mode }) => ({
  main: {
    resolve: { alias },
    // También la app instalada usa la carpeta del proyecto: los documentos no van en el instalador.
    define: {
      __DOCUMENTS_DIR__: JSON.stringify(resolve(__dirname, 'public/documentacion'))
    }
  },
  preload: { resolve: { alias } },
  renderer: { resolve: { alias }, plugins: [react(), supabaseCsp(mode), strictCsp] }
}))
