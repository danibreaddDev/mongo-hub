import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'

const alias = { '@shared': resolve(__dirname, 'src/shared') }

/** Los scripts en línea y el websocket solo hacen falta para la recarga en desarrollo. */
const strictCsp: Plugin = {
  name: 'strict-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html
      .replace("script-src 'self' 'unsafe-inline'", "script-src 'self'")
      .replace("connect-src 'self' ws://localhost:*", "connect-src 'self'")
}

export default defineConfig({
  main: { resolve: { alias } },
  preload: { resolve: { alias } },
  renderer: { resolve: { alias }, plugins: [react(), strictCsp] }
})
