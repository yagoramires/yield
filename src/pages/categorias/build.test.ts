import { describe, expect, it } from 'vitest'
import type { Category, CategoryRule } from '../../domain/records'
import type { Subscription } from '../../domain/assinaturas'
import { compareCategories, deleteImpact, mediaMensal, nextCharges, parteDoTotal, totalsOfSubscriptions, validateCategoryName } from './build'

const c = (id: string, name: string, countsAsSpending = true): Category => ({ id, name, countsAsSpending, builtin: false, icon: null, color: null })
const cats = [c('mercado', 'Mercado'), c('pet', 'Pet'), c('fatura', 'Pagamento de fatura', false)]

describe('validateCategoryName', () => {
  it('vazio', () => expect(() => validateCategoryName('  ', cats)).toThrow('Digite um nome para a categoria'))
  it('repetido ignorando acento e caixa', () => {
    expect(() => validateCategoryName(' MERCADO ', cats)).toThrow('Já existe uma categoria com esse nome')
    expect(() => validateCategoryName('pagamento de fatúra', cats)).toThrow('Já existe uma categoria com esse nome')
  })
  it('devolve aparado; permite o próprio nome', () => {
    expect(validateCategoryName('  Lazer ', cats)).toBe('Lazer')
    expect(validateCategoryName('Pet', cats, 'pet')).toBe('Pet')
  })
})

describe('totalsOfSubscriptions', () => {
  const s = (o: Partial<Subscription>): Subscription => ({ merchantKey: 'k', name: 'N', accountId: 'a', categoryId: null, period: 'mensal', amountCents: 1000, monthlyCents: 1000, yearlyCents: 12000, lastDate: '2026-10-01', nextDate: '2026-11-01', active: true, canceledAt: null, charges: 3, previousAmountCents: null, lastCents: 3990, informed: false, ...o })
  it('soma só as ativas', () => {
    expect(totalsOfSubscriptions([s({}), s({ monthlyCents: 500, yearlyCents: 6000 }), s({ active: false })])).toEqual({ monthlyCents: 1500, yearlyCents: 18000, active: 2, stopped: 1 })
  })
  it('próximas cobranças: só ativas, até 30 dias, por data (a atrasada entra primeiro)', () => {
    const r = nextCharges([
      s({ merchantKey: 'b', nextDate: '2026-11-05', amountCents: 300 }), s({ merchantKey: 'a', nextDate: '2026-10-20', amountCents: 200 }),
      s({ merchantKey: 'c', nextDate: '2026-11-27', amountCents: 400 }), s({ merchantKey: 'd', nextDate: '2026-11-28', amountCents: 999 }),
      s({ merchantKey: 'e', nextDate: '2026-11-01', active: false }),
    ], '2026-10-28')
    expect(r.list.map(x => x.merchantKey)).toEqual(['a', 'b', 'c'])
    expect(r.totalCents).toBe(900)
  })
})

describe('deleteImpact', () => {
  it('conta regras e escolhas manuais da categoria', () => {
    const rules: CategoryRule[] = [{ id: '1', pattern: 'a', categoryId: 'pet' }, { id: '2', pattern: 'b', categoryId: 'mercado' }]
    expect(deleteImpact('pet', rules, { f1: 'pet', f2: 'pet', f3: 'mercado' })).toEqual({ rules: 1, overrides: 2 })
  })
})

it('compareCategories: por peso, com a que zerou, a nova e a mudança pequena como igual', () => {
  const cur = new Map([['mercado', 82000], ['saude', 15000], ['pets', 5000]])
  const prev = new Map([['mercado', 66000], ['saude', 14800], ['lazer', 8000], ['viagem', 0]])
  expect(compareCategories(cur, prev)).toEqual([
    { id: 'mercado', cents: 82000, prevCents: 66000, deltaCents: 16000, same: false },
    { id: 'saude', cents: 15000, prevCents: 14800, deltaCents: 200, same: true },
    { id: 'pets', cents: 5000, prevCents: 0, deltaCents: 5000, same: false },
    { id: 'lazer', cents: 0, prevCents: 8000, deltaCents: -8000, same: false },
  ])
})

it('parteDoTotal: em palavras só perto da metade', () => {
  expect([[23, 100], [47, 100], [50, 100], [53, 100], [80, 100], [5, 5]].map(([a, b]) => parteDoTotal(a, b))).toEqual(['23%', 'Quase metade', 'Metade', 'Mais da metade', '80%', '100%'])
})

it('mediaMensal: sem o mês aberto e sem os meses antes do primeiro gasto', () => {
  const h = (month: string, by: Record<string, number>) => ({ month, by: new Map(Object.entries(by)) })
  const history = [h('2026-08', {}), h('2026-09', { lazer: 500 }), h('2026-10', { mercado: 3000 }), h('2026-11', { mercado: 6000 }), h('2026-12', { mercado: 90000 })]
  expect(mediaMensal(history, 'mercado', '2026-12')).toBe(3000)
  expect(mediaMensal([h('2026-12', { mercado: 100 })], 'mercado', '2026-12')).toBe(0)
})
