import { Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { memberDebt } from '@shared/debts'
import { localDate } from '@shared/event-dates'
import { formatMoney, parseAmount, type Member, type Subscription } from '@shared/money'
import { formatAmountInput } from './amount'
import { useMoney } from './MoneyLayout'

/** La parte se guarda como texto mientras se escribe. */
type Row = Omit<Member, 'share'> & { share: string }

const newRow = (): Row => ({
  id: crypto.randomUUID(),
  name: '',
  share: '',
  since: localDate(),
  carried: [],
  carriedUntil: null,
  payments: []
})

/** Personas con las que se comparte la suscripción. Se envían como JSON en el formulario. */
export function MembersField({
  subscription,
  error
}: {
  subscription?: Subscription
  error?: string
}) {
  const { subscriptions } = useMoney()
  const field = useRef<HTMLFieldSetElement>(null)
  const [failure, setFailure] = useState('')
  const saved = subscription?.members ?? []
  const [rows, setRows] = useState<Row[]>(() =>
    saved.map((member) => ({ ...member, share: formatAmountInput(member.share)! }))
  )
  const names = [
    ...new Set(subscriptions.flatMap((item) => item.members.map((member) => member.name)))
  ]

  const change = (id: string, changes: Partial<Row>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)))

  /** Entre todos y yo; los céntimos que no se pueden repartir los pongo yo. */
  const splitEvenly = () => {
    const input = field.current?.form?.elements.namedItem('amount')
    const amount = input instanceof HTMLInputElement ? Number(parseAmount(input.value)) : NaN
    if (!(amount > 0)) {
      setFailure('Escribe antes el importe de la suscripción.')
      return
    }
    setFailure('')
    const share = Math.floor(Math.round(amount * 100) / (rows.length + 1)) / 100
    setRows(rows.map((row) => ({ ...row, share: formatAmountInput(share)! })))
  }

  return (
    <fieldset className="songs members wide" ref={field}>
      <legend>Compartida con</legend>
      <input type="hidden" name="members" value={JSON.stringify(rows)} />
      {rows.length > 0 && (
        <>
          <div className="members-header" aria-hidden>
            <span>Nombre</span>
            <span>Paga (€)</span>
            <span>Desde</span>
          </div>
          <ol>
            {rows.map((row, index) => {
              const name = row.name.trim() || `persona ${index + 1}`
              const member = saved.find((item) => item.id === row.id)
              const debt = subscription && member ? memberDebt(subscription, member) : 0
              return (
                <li key={row.id}>
                  <input
                    aria-label={`Nombre de la persona ${index + 1}`}
                    list="money-people"
                    value={row.name}
                    maxLength={200}
                    autoComplete="off"
                    autoFocus={!member}
                    onChange={(event) => change(row.id, { name: event.target.value })}
                  />
                  <input
                    aria-label={`Lo que paga ${name} en cada cobro`}
                    inputMode="decimal"
                    value={row.share}
                    autoComplete="off"
                    onChange={(event) => change(row.id, { share: event.target.value })}
                  />
                  <input
                    aria-label={`Desde cuándo paga ${name}`}
                    type="date"
                    value={row.since}
                    readOnly={!!member && subscription?.status === 'cancelled'}
                    onChange={(event) => change(row.id, { since: event.target.value })}
                  />
                  <button
                    type="button"
                    aria-label={`Quitar a ${name}`}
                    title={
                      debt > 0
                        ? `Debe ${formatMoney(debt)}: apunta su pago o pon su parte a 0`
                        : undefined
                    }
                    disabled={debt > 0}
                    onClick={() => setRows(rows.filter((other) => other.id !== row.id))}
                  >
                    <X size={16} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      )}
      <datalist id="money-people">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="songs-actions">
        <button type="button" onClick={() => setRows([...rows, newRow()])}>
          <Plus size={16} aria-hidden /> Añadir persona
        </button>
        {rows.length > 0 && (
          <button type="button" onClick={splitEvenly}>
            Repartir a partes iguales
          </button>
        )}
      </div>
      {(error || failure) && (
        <p className="field-error" role="alert">
          {error || failure}
        </p>
      )}
      {rows.length > 0 && (
        <p className="hint">
          Se les suma su parte en cada cobro desde esa fecha. Si alguien lo deja y aún te debe
          dinero, pon su parte a 0 para conservar la deuda.
        </p>
      )}
    </fieldset>
  )
}
