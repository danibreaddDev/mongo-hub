/** Carpeta public/documentacion del proyecto; se fija al compilar. */
declare const __DOCUMENTS_DIR__: string

declare module '*?raw' {
  const text: string
  export default text
}

declare module '*?nodeWorker' {
  import type { Worker, WorkerOptions } from 'node:worker_threads'
  export default function (options: WorkerOptions): Worker
}

declare module 'libheif-js/wasm-bundle' {
  import type { MainModule } from 'libheif-js/libheif-wasm/libheif'
  const libheif: MainModule
  export default libheif
}
