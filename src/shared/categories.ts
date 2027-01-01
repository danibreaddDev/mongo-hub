import type { Transaction, TransactionInput } from './money'

export const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)

/** Concepto sin números, que cambian de una vez a otra (fechas, tarjetas, referencias). */
export const conceptKey = (concept: string): string =>
  words(concept)
    .filter((word) => !/\d/.test(word))
    .join(' ')

export const sameCategory = (a: string | null, b: string): boolean =>
  a?.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es')

/** Palabras que dicen de qué es un gasto. Solo las claras: lo demás lo clasifica la persona. */
const KEYWORDS: Record<string, Set<string>> = {
  Restaurantes: new Set(
    (
      'restaurante restaurant bar cafe cafeteria cerveceria churreria heladeria hamburgueseria pizzeria ' +
      'pizza burger kebab sushi ramen wok taberna tapas meson asador gastrobar bistro trattoria ' +
      'chiringuito cena cenas mcdonald mcdonalds kfc telepizza dominos starbucks vips goiko ginos ' +
      'tagliatella glovo ubereats eats eat'
    ).split(' ')
  ),
  Ocio: new Set(
    (
      'cine cines cinesa yelmo kinepolis teatro concierto festival entradas ticketmaster museo zoo ' +
      'bolera bowling billar karting karaoke discoteca pub steam playstation nintendo xbox videojuegos'
    ).split(' ')
  )
}

function guess(concept: string): string | null {
  const found = words(concept)
  return (
    Object.entries(KEYWORDS).find(([, keywords]) => found.some((word) => keywords.has(word)))?.[0] ??
    null
  )
}

type Categorized = Pick<TransactionInput, 'type' | 'category' | 'concept'>

/**
 * Da la categoría de un movimiento. Si un gasto no tiene, usa la última que se puso a otro con el
 * mismo concepto y, si no hay, la que digan sus palabras. No se guarda: al corregir uno, cambian
 * todos los que no tienen una propia.
 */
export function categorizer(transactions: Transaction[]): (item: Categorized) => string | null {
  const learned = new Map<string, Transaction>()
  for (const item of transactions) {
    const key = conceptKey(item.concept)
    if (item.type !== 'expense' || !item.category || !key) continue
    const known = learned.get(key)
    if (!known || item.updatedAt > known.updatedAt) learned.set(key, item)
  }
  return ({ type, category, concept }) => {
    if (category || type === 'income') return category
    return learned.get(conceptKey(concept))?.category ?? guess(concept)
  }
}
