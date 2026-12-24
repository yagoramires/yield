import { expect, it } from 'vitest'
import { temSerie } from './charts'

it('temSerie: precisa de 2 valores não nulos', () => {
  expect(temSerie([])).toBe(false)
  expect(temSerie([5])).toBe(false)
  expect(temSerie([null, 5, null])).toBe(false)
  expect(temSerie([1, 2])).toBe(true)
})
