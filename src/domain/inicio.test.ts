import { describe, expect, it } from 'vitest'
import { budgetTone } from './inicio'

describe('budgetTone', () => {
  it.each([[79, 100, 'verde'], [80, 100, 'amarelo'], [100, 100, 'amarelo'], [101, 100, 'vermelho'], [1, 0, 'vermelho'], [0, 0, 'verde']] as const)('%i de %i é %s', (r, g, t) => {
    expect(budgetTone(r, g)).toBe(t)
  })
})
