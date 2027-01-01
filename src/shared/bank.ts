import type { Account, BankMovementInput } from './money'

/** Bancos que se pueden conectar, con el nombre que usa Enable Banking. Para añadir otro basta con esto. */
export const BANKS = {
  cajamar: { label: 'Cajamar', name: 'Cajamar Caja Rural', country: 'ES', account: 'bank' }
} satisfies Record<string, { label: string; name: string; country: string; account: Account }>
export type BankId = keyof typeof BANKS

export const isBank = (id: string): id is BankId => Object.hasOwn(BANKS, id)
export const bankLabel = (id: string): string => (isBank(id) ? BANKS[id].label : id)
/** La cuenta que se elige en las suscripciones que se cobran en este banco. */
export const bankAccount = (id: string): Account | undefined =>
  isBank(id) ? BANKS[id].account : undefined

export interface BankAccount {
  /** Últimas cifras del número. */
  ending: string
  /** Saldo en euros en la última lectura; null si no se sabe. */
  balance: number | null
}

/** Lo que suman las cuentas; null si falta el saldo de alguna. */
export const totalBalance = (accounts: BankAccount[]): number | null =>
  accounts.length === 0 || accounts.some(({ balance }) => balance === null)
    ? null
    : Math.round(accounts.reduce((sum, { balance }) => sum + balance! * 100, 0)) / 100

export interface BankConnection {
  bank: BankId
  accounts: BankAccount[]
  /** Hasta cuándo vale el permiso. */
  validUntil: string
  /** Última vez que se leyó; null si aún no se ha leído. */
  syncedAt: string | null
  /** El banco ya no acepta el permiso. */
  expired: boolean
}

export interface BankStatus {
  /** Si ya están el ID de la aplicación y su clave. */
  configured: boolean
  connections: BankConnection[]
}

export interface BankSetup {
  applicationId: string
  /** Contenido del archivo .pem. */
  privateKey: string
}

export type BankResult<Value> = { ok: true; value: Value } | { ok: false; message: string }

/** Error con un mensaje que se puede enseñar tal cual. */
export class BankError extends Error {
  constructor(
    message: string,
    /** El permiso ya no vale: hay que volver a darlo. */
    readonly expired = false
  ) {
    super(message)
  }
}

/** Lectura de las cuentas. No hay forma de mover dinero. */
export interface BankReader {
  status(): Promise<BankStatus>
  setup(setup: BankSetup): Promise<void>
  /** Abre el navegador para dar permiso en el banco. */
  start(bank: BankId): Promise<void>
  /** Termina la conexión con la dirección a la que llega el navegador. */
  finish(address: string, since: string): Promise<void>
  /** Movimientos nuevos y recientes. Sin forzar, solo de los bancos que lleven horas sin leerse. */
  read(force: boolean): Promise<BankMovementInput[]>
  disconnect(bank: BankId): Promise<void>
}
