const normalize = (text: string): string =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Busca sin distinguir mayúsculas ni tildes; deben aparecer todas las palabras. */
export function matches(query: string, values: (string | number | null)[]): boolean {
  const text = normalize(values.filter((value) => value !== null).join(' '))
  return normalize(query)
    .split(/\s+/)
    .every((word) => text.includes(word))
}
