import { describe, expect, it } from 'vitest'
import { editedByLabel } from './EditedBy'

describe('editedByLabel', () => {
  const names = new Map([['g1', 'Ana']])
  it('sem autor ou do próprio dono não mostra nada', () => {
    expect(editedByLabel(null, 'p1', names)).toBeNull()
    expect(editedByLabel('p1', 'p1', names)).toBeNull()
  })
  it('do gestor mostra o nome, ou "gestor" se não souber', () => {
    expect(editedByLabel('g1', 'p1', names)).toBe('editado por Ana')
    expect(editedByLabel('g2', 'p1', names)).toBe('editado por gestor')
  })
})
