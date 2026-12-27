/** «2026-01-10» → «10 ene 2026»: con el mes a la vista para reconocer cada cobro. */
export const formatChargeDate = (date: string): string =>
  new Date(date).toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  })
