import { revolutTransfers } from '@shared/bank-movements'
import { formatMoney } from '@shared/money'
import { useMoney } from './MoneyLayout'

/** Lo que se ha movido con Revolut en un mes, que no suma en los totales. */
export function TransferHint({ month }: { month: string }) {
  const { sent, returned } = revolutTransfers(useMoney().movements, month)
  const parts = [
    sent > 0 && `${formatMoney(sent)} enviados`,
    returned > 0 && `${formatMoney(returned)} recibidos`
  ].filter(Boolean)
  if (parts.length === 0) return null
  return (
    <p className="hint">
      Traspasos con Revolut: {parts.join(' y ')}. No suman, porque el dinero sigue siendo tuyo.
    </p>
  )
}
