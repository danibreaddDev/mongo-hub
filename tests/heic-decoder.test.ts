import { expect, test } from 'vitest'
import { decodeHeic } from '../src/main/heic-decoder'

test('avisa si el archivo no es una foto HEIC y sigue funcionando', () => {
  const broken = new TextEncoder().encode('esto no es una foto')
  expect(() => decodeHeic(broken)).toThrow('HEIC no compatible')
  expect(() => decodeHeic(broken, 320)).toThrow('HEIC no compatible')
})
