import { expect, it } from 'vitest'
import { isSystemWrite } from './modules'

it('system só vale para a manutenção automática do app', () => {
  for (const fn of ['ops.refreshQuotes', 'repo.renormalizeBrokers', 'yahoo.repairCryptoSymbols', 'orcamentoRepo.createMonth']) expect(isSystemWrite(fn, []), fn).toBe(true)
  for (const fn of ['gastosRepo.saveCategory', 'repo.saveNote', 'orcamentoRepo.savePotes', 'constructor']) expect(isSystemWrite(fn, []), fn).toBe(false)
})

it('linha do orçamento só é automática com sourceKey', () => {
  expect(isSystemWrite('orcamentoRepo.saveLine', [{ sourceKey: 'sub:netflix@2026-12' }])).toBe(true)
  for (const args of [[{ sourceKey: null }], [{}], [null], []]) expect(isSystemWrite('orcamentoRepo.saveLine', args)).toBe(false)
})
