/** Importe como se escribe en un formulario: «12,99». */
export const formatAmountInput = (amount?: number): string | undefined =>
  amount?.toFixed(2).replace('.', ',')
