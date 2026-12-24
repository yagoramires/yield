import { describe, expect, it } from 'vitest'
import { categoryPath, planKindOf, asSpending, type PlanCategory } from './categoriaPlano'

const c = (id: string, extra: Partial<PlanCategory> = {}): PlanCategory => ({ id, name: id, countsAsSpending: true, builtin: true, icon: null, color: null, ...extra })
const map = (...cs: PlanCategory[]) => new Map(cs.map(x => [x.id, x]))

describe('planKindOf', () => {
  it('infere pelos padrões quando não há escolha', () => {
    const all = map(c('moradia'), c('lazer'), c('investimento', { countsAsSpending: false }), c('transferencia', { countsAsSpending: false }), c('receita', { countsAsSpending: false }))
    expect([...all.values()].map(x => planKindOf(x, all))).toEqual(['fixo', 'variavel', 'guardado', 'fora', 'entrada'])
  })
  it('a escolha salva vence e a sub sem escolha segue a de cima', () => {
    const all = map(c('lazer', { planKind: 'guardado' }), c('viagem-sub', { parentId: 'lazer' }), c('cinema', { parentId: 'lazer', planKind: 'variavel' }))
    expect(planKindOf(all.get('viagem-sub')!, all)).toBe('guardado')
    expect(planKindOf(all.get('cinema')!, all)).toBe('variavel')
  })
})

describe('categoryPath e asSpending', () => {
  it('mostra Categoria › Sub', () => {
    const all = map(c('alimentacao', { name: 'Alimentação' }), c('mercado', { name: 'Mercado', parentId: 'alimentacao' }))
    expect(categoryPath(all.get('mercado')!, all)).toEqual({ parent: 'Alimentação', name: 'Mercado' })
    expect(categoryPath(all.get('alimentacao')!, all)).toEqual({ parent: null, name: 'Alimentação' })
  })
  it('categoria Guardado ou Fora do plano deixa de contar como gasto', () => {
    const out = asSpending([c('lazer', { planKind: 'guardado' }), c('viagem', { planKind: 'fora' }), c('mercado')])
    expect(out.get('lazer')!.countsAsSpending).toBe(false)
    expect(out.get('viagem')!.countsAsSpending).toBe(false)
    expect(out.get('mercado')!.countsAsSpending).toBe(true)
  })
})
