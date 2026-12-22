import { expect, it } from 'vitest'
import { exportName } from './MeusDados'

it('nome do arquivo usa o dia de Brasília', () => {
  expect(exportName(Date.parse('2026-12-22T02:30:00Z'))).toBe('yield-2026-12-21.json') // 23:30 BRT
  expect(exportName(Date.parse('2026-12-22T12:00:00Z'))).toBe('yield-2026-12-22.json')
})
