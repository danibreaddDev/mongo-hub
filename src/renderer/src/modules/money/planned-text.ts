import { formatMoney, type totalsOf } from '@shared/money'

/** «20,00 € de ingresos y 5,00 € de gastos», o vacío si no hay nada previsto. */
export const plannedText = ({ income, expense }: ReturnType<typeof totalsOf>): string =>
  [
    income > 0 && `${formatMoney(income)} de ingresos`,
    expense > 0 && `${formatMoney(expense)} de gastos`
  ]
    .filter(Boolean)
    .join(' y ')
