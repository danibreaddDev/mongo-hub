import { BankError, type BankReader, type BankResult } from '@shared/bank'
import { moneyRepository } from './repository'

async function unwrap<Value>(result: Promise<BankResult<Value>>): Promise<Value> {
  const answer = await result
  if (answer.ok) return answer.value
  throw new BankError(answer.message)
}

const { bank } = window.hub

/** Conexión con los bancos, solo para leer. Los movimientos se guardan en el repositorio. */
export const bankReader: BankReader = {
  status: () => unwrap(bank.status()),
  setup: (setup) => unwrap(bank.setup(setup)),
  start: (id) => unwrap(bank.start(id)),
  finish: (address, since) => unwrap(bank.finish(address, since)),
  read: (force) => unwrap(bank.read(force)),
  disconnect: (id) => unwrap(bank.disconnect(id))
}

export const bankFailure = (error: unknown): string =>
  error instanceof BankError ? error.message : 'No se ha podido guardar. Inténtalo de nuevo.'

/** Avisa de que ha terminado una lectura, también si no trae movimientos: puede cambiar el saldo. */
export const BANK_READ = 'bank-read'

let last: Promise<unknown> = Promise.resolve()

/**
 * Lee los bancos y guarda los movimientos nuevos. Devuelve cuántos son y lo que ha fallado. Sin forzar, solo consulta
 * los que lleven horas sin leerse. De una en una, para no guardar dos veces lo mismo.
 */
export function readBanks(force = false): Promise<{ added: number; failure: string | null }> {
  const next = last.then(async () => {
    const { movements, failure } = await bankReader.read(force)
    if (failure) console.warn(failure)
    if (movements.length === 0) return { added: 0, failure }
    const saved = await moneyRepository.bankMovements.list()
    const known = new Set(saved.map(({ reference }) => reference))
    const added = movements.filter(({ reference }) => !known.has(reference))
    for (const movement of added) await moneyRepository.bankMovements.create(movement)
    return { added: added.length, failure }
  })
  last = next.catch(() => {}).then(() => window.dispatchEvent(new Event(BANK_READ)))
  return next
}
