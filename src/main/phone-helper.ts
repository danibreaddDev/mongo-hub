import { spawn, type ChildProcess } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { app } from 'electron'
import script from './phone-helper.ps1?raw'

const IDLE_MS = 60_000
const TIMEOUT_MS = 60_000

export interface PhoneEntry {
  path: string
  name: string
}
export interface PhoneFileEntry extends PhoneEntry {
  size: number | null
  /** Fecha y hora del móvil, sin zona horaria. */
  date: string | null
}

type Request =
  | { action: 'devices' }
  | { action: 'folders' | 'files'; path: string }
  | { action: 'thumbnail'; path: string; side: number }
  | { action: 'read'; path: string; start: number; length: number }
  | { action: 'copy'; path: string; folder: string; name: string }

interface Job {
  request: Request
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onProgress?: (count: number) => void
  /** Cede el paso a todo lo demás. */
  low: boolean
}

let helper: ChildProcess | null = null
let idleTimer: NodeJS.Timeout | undefined
/** El móvil solo atiende una petición a la vez. */
let current: (Job & { timer?: NodeJS.Timeout }) | null = null
let queue: Job[] = []

function start(): ChildProcess {
  // PowerShell no puede leer dentro del paquete de la app instalada.
  const path = join(app.getPath('userData'), 'phone-helper.ps1')
  writeFileSync(path, script)
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path],
    { windowsHide: true }
  )
  const stop = (error: Error) => {
    if (helper !== child) return
    helper = null
    clearTimeout(current?.timer)
    const jobs = current ? [current, ...queue] : queue
    current = null
    queue = []
    for (const job of jobs) job.reject(error)
  }
  child.on('error', stop)
  child.on('exit', () => stop(new Error('Se ha cerrado el lector del móvil')))
  child.stdin.on('error', stop)
  child.stderr.on('data', (data) => console.error(String(data)))
  createInterface({ input: child.stdout }).on('line', (line) => {
    const answer = JSON.parse(line) as {
      result?: unknown
      error?: string
      progress?: number
    }
    const job = current
    if (!job) return
    if (answer.progress !== undefined) {
      job.timer?.refresh()
      job.onProgress?.(answer.progress)
      return
    }
    clearTimeout(job.timer)
    current = null
    if (answer.error === undefined) job.resolve(answer.result)
    else job.reject(new Error(answer.error))
    next()
  })
  return child
}

export function stopPhoneHelper(): void {
  clearTimeout(idleTimer)
  helper?.kill()
}

/** Envía la siguiente petición. Las miniaturas ceden el paso a todo lo demás. */
function next(): void {
  if (current) return
  clearTimeout(idleTimer)
  if (queue.length === 0) {
    idleTimer = setTimeout(stopPhoneHelper, IDLE_MS)
    return
  }
  const urgent = queue.findIndex((job) => !job.low)
  const [job] = queue.splice(Math.max(0, urgent), 1)
  helper ??= start()
  const child = helper
  current = job!
  // Copiar un vídeo puede tardar mucho; lo demás, si tarda, es que el móvil no responde.
  if (job!.request.action !== 'copy') {
    current.timer = setTimeout(() => child.kill(), TIMEOUT_MS)
  }
  child.stdin!.write(`${JSON.stringify(job!.request)}\n`)
}

/** El lector se abre al usarlo y se cierra solo cuando deja de hacer falta. */
const ask = <Result>(
  request: Request,
  onProgress?: (count: number) => void,
  low = false
): Promise<Result> =>
  new Promise<Result>((resolve, reject) => {
    queue.push({ request, resolve: resolve as (value: unknown) => void, reject, onProgress, low })
    next()
  })

export const phone = {
  devices: () => ask<PhoneEntry[]>({ action: 'devices' }),
  folders: (path: string) => ask<PhoneEntry[]>({ action: 'folders', path }),
  files: (path: string, onProgress: (count: number) => void) =>
    ask<PhoneFileEntry[]>({ action: 'files', path }, onProgress),
  /** JPEG en base64. */
  thumbnail: (path: string, side: number) =>
    ask<string>({ action: 'thumbnail', path, side }, undefined, true),
  /** Trozo del archivo en base64. */
  read: (path: string, start: number, length: number, low: boolean) =>
    ask<string>({ action: 'read', path, start, length }, undefined, low),
  copy: (path: string, folder: string, name: string) =>
    ask<boolean>({ action: 'copy', path, folder, name })
}
