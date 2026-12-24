import { describe, expect, it } from 'vitest'
import type { VarRow } from './orcamento'
import type { PlanItem } from './planoAuto'
import { linhasDoPlano, poteDe, potesDoMes, type LinhaPlano } from './potes'

const item = (key: string, bloco: PlanItem['bloco'], categoryId: string | null, amountCents: number) => ({ key, bloco, categoryId, amountCents }) as PlanItem
const row = (categoryId: string | null, realCents: number) => ({ categoryId, realCents }) as VarRow
const cats = [{ id: 'casa', parentId: null }, { id: 'luz', parentId: 'casa' }, { id: 'bar', parentId: null }]
const soma = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0)

describe('linhasDoPlano', () => {
  it('as somas batem com os cards do Início', () => {
    const fixos = [item('a', 'fixo', 'casa', 1000), item('b', 'fixo', null, 200)]
    const variaveis = [item('c', 'variavel', 'bar', 300)]
    const guardado = [item('d', 'guardado', 'inv', 400)]
    const pago: Record<string, number> = { a: 990 }
    const linhas = linhasDoPlano({
      fixos, variaveis, guardado, pagoCents: it => pago[it.key] ?? 0,
      fixasForaDoPlano: [row('luz', 50)], varRows: [row('bar', 120), row(null, 30)],
      guardadoMes: new Map([['inv', 500], ['res', -80]]),
    })
    expect(soma(linhas, l => l.plannedCents)).toBe(1000 + 200 + 300 + 400)
    expect(soma(linhas, l => l.realCents)).toBe(990 + 50 + 120 + 30 + 500 - 80)
  })
})

describe('poteDe', () => {
  it('atribuição da categoria ganha', () => expect(poteDe('luz', 'fixo', cats, { luz: 'conforto', casa: 'metas' })).toBe('conforto'))
  it('herda da categoria-pai', () => expect(poteDe('luz', 'variavel', cats, { casa: 'metas' })).toBe('metas'))
  it('usa o padrão do bloco', () => {
    expect(poteDe('bar', 'fixo', cats, {})).toBe('custos_fixos')
    expect(poteDe('bar', 'guardado', cats, {})).toBe('liberdade')
    expect(poteDe(null, 'fixo', cats, {})).toBe('custos_fixos')
    expect(poteDe(null, 'guardado', cats, {})).toBe('liberdade')
  })
  it('variável sem atribuição cai em sem pote', () => {
    expect(poteDe('bar', 'variavel', cats, {})).toBeNull()
    expect(poteDe(null, 'variavel', cats, {})).toBeNull()
  })
})

describe('potesDoMes', () => {
  const l = (bloco: LinhaPlano['bloco'], categoryId: string | null, plannedCents: number, realCents: number): LinhaPlano => ({ bloco, categoryId, plannedCents, realCents })

  it('preserva as somas', () => {
    const linhas = [l('fixo', 'casa', 1000, 990), l('variavel', 'bar', 300, 120), l('variavel', null, 0, 30), l('guardado', 'inv', 400, -80)]
    const out = potesDoMes(linhas, cats, {})
    expect(soma(out, p => p.planejadoCents ?? 0)).toBe(1700)
    expect(soma(out, p => p.realizadoCents)).toBe(1060)
  })
  it('pote sem planejado tem planejadoCents null, mas aparece se tiver realizado', () => {
    expect(potesDoMes([l('variavel', 'bar', 0, 120)], cats, { bar: 'prazeres' })).toEqual([{ pote: 'prazeres', planejadoCents: null, realizadoCents: 120 }])
  })
  it('ordem de POTES, sem pote por último, vazios não aparecem', () => {
    const linhas = [l('variavel', null, 10, 0), l('guardado', 'inv', 20, 0), l('variavel', 'bar', 30, 0), l('fixo', 'casa', 40, 0), l('variavel', 'luz', 0, 0)]
    expect(potesDoMes(linhas, cats, { bar: 'conforto', luz: 'metas' }).map(p => p.pote)).toEqual(['custos_fixos', 'conforto', 'liberdade', null])
  })
})
