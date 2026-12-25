/**
 * Cuándo se hizo una foto o vídeo. Manda la fecha del nombre (IMG_20260710_223015.jpg):
 * la del archivo cambia al editarlo o al pasarlo de un móvil a otro.
 */
export function captureDate(
  name: string,
  modified: string | null
): { date: string | null; time: string | null } {
  const match =
    /(?<!\d)(20\d{2})-?(0[1-9]|1[0-2])-?(0[1-9]|[12]\d|3[01])(?:[-_ ]?([01]\d|2[0-3])[-.]?([0-5]\d)[-.]?[0-5]\d)?/.exec(
      name
    )
  const modifiedDate = modified?.slice(0, 10) ?? null
  const modifiedTime = modified?.slice(11, 16) ?? null
  if (!match) return { date: modifiedDate, time: modifiedTime }
  const date = `${match[1]}-${match[2]}-${match[3]}`
  if (match[4]) return { date, time: `${match[4]}:${match[5]}` }
  return { date, time: date === modifiedDate ? modifiedTime : null }
}
