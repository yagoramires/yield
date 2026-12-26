import { describe, expect, it } from 'vitest'
import type { BudgetLine, Category } from '../../domain/records'
import { contaDaSobra, contaDoSaldo, monthProgress, pace, planLines, spendingPlan } from './build'

describe('monthProgress', () => {
  it('dia 15 de um mês de 30 é metade', () => expect(monthProgress('2026-09', '2026-09-15')).toBeCloseTo(0.5))
  it('mês passado é 1 e futuro é 0', () => {
    expect(monthProgress('2026-08', '2026-09-15')).toBe(1)
    expect(monthProgress('2026-10', '2026-09-15')).toBe(0)
  })
})

describe('contaDoSaldo', () => {
  const plan = { ent: 10000, fix: 3000, var: 2000, guard: 1000 }
  it('parte do saldo, tira a fatura e as contas que faltam, sem estimar gasto variável', () => {
    expect(contaDoSaldo(5000, 800, 1200, plan, { ent: 4000, fix: 1800, var: 1500, guard: 400 }, 0.5))
      .toEqual({ ent: 6000, fix: 1200, var: 0, guard: 600, sobra: 8400 })
  })
  it('investir mais que a meta com dinheiro de outra conta não deixa o mês negativo', () => {
    const real = { ent: 10000, fix: 3000, var: 1000, guard: 20000 }
    expect(contaDaSobra(plan, real, 0.5).sobra).toBe(-15000)
    expect(contaDoSaldo(4000, 0, 0, plan, real, 0.5).sobra).toBe(4000)
  })
})

describe('contaDaSobra', () => {
  const plan = { ent: 10000, fix: 3000, var: 2000, guard: 1000 }
  it('no meio do mês: o maior entre plano e real, com os variáveis no ritmo', () => {
    expect(contaDaSobra(plan, { ent: 4000, fix: 3500, var: 1500, guard: 0 }, 0.5)).toEqual({ ent: 10000, fix: 3500, var: 3000, guard: 1000, sobra: 2500 })
  })
  it('guardar mais do que entrou deixa a sobra negativa', () => {
    expect(contaDaSobra(plan, { ent: 0, fix: 0, var: 0, guard: 20000 }, 0.5).sobra).toBe(-13000)
  })
  it('mês futuro usa o plano; mês fechado, só o que aconteceu; fechado sem lançamento, o plano', () => {
    const real = { ent: 9000, fix: 1800, var: 500, guard: 0 }
    expect(contaDaSobra(plan, real, 0).var).toBe(2000)
    expect(contaDaSobra(plan, real, 1)).toEqual({ ...real, sobra: 6700 })
    expect(contaDaSobra(plan, { ent: 0, fix: 0, var: 0, guard: 0 }, 1).sobra).toBe(4000)
  })
})

describe('spendingPlan', () => {
  const cats: Category[] = [
    { id: 'moradia', name: 'Moradia', countsAsSpending: true, builtin: true, icon: null, color: null },
    { id: 'investimento', name: 'Investimento', countsAsSpending: false, builtin: true, icon: null, color: null },
  ]
  const line = (o: Partial<BudgetLine>): BudgetLine => ({ id: 'x', month: '2026-10', kind: 'saida', name: 'x', amountCents: 0, recurring: true, position: 0, categoryId: null, installmentCurrent: null, installmentTotal: null, sourceId: null, grupo: null, sourceKey: null, ...o })
  it('tira do planejado as saídas em categorias que não contam como gasto', () => {
    const lines = [
      line({ amountCents: 280000, categoryId: 'moradia' }),
      line({ amountCents: 300000, categoryId: 'investimento' }),
      line({ amountCents: 80000 }),
      line({ kind: 'entrada', amountCents: 999900 }),
    ]
    expect(spendingPlan(lines, cats)).toEqual({ plannedCents: 360000, reservedCents: 300000 })
  })
  it('saída no bloco de investimento e metas também fica fora do gasto', () => {
    expect(spendingPlan([line({ amountCents: 500, grupo: 'meta' }), line({ amountCents: 70, categoryId: 'moradia', grupo: 'fixo' })], cats)).toEqual({ plannedCents: 70, reservedCents: 500 })
  })
  it('soma a meta dos variáveis: o limite total, ou as metas por categoria', () => {
    expect(spendingPlan([line({ amountCents: 70 })], cats, new Map([['cat:a', 100], ['cat:b', 200], ['investir', 9]])).plannedCents).toBe(370)
    expect(spendingPlan([], cats, new Map([['cat:a', 100], ['variaveis', 250]])).plannedCents).toBe(250)
    expect(spendingPlan([line({ amountCents: 40, grupo: 'variavel' })], cats, new Map([['variaveis', 250]])).plannedCents).toBe(250)
  })
})

describe('pace', () => {
  it('projeta o fim do mês pelo ritmo; sem projeção no começo ou fora do mês corrente', () => {
    expect([pace(1000, 0.25), pace(1000, 0), pace(1000, 1)]).toEqual([4000, null, null])
  })
})


describe('planLines', () => {
  it('fixos, parcelas e linhas criadas viram linhas com o ajuste; limite e meta não', () => {
    const base = { edited: null, since: null } as const
    const l: BudgetLine = { id: 'l1', month: '2026-12', kind: 'saida', name: 'Sofá', amountCents: 100, recurring: true, position: 0, categoryId: 'casa', installmentCurrent: 2, installmentTotal: 5, sourceId: null, sourceKey: null, grupo: 'fixo' }
    const ls = planLines([
      { ...base, key: 'linha:saida:sofa', bloco: 'fixo', name: 'Sofá novo', categoryId: 'casa', amountCents: 120, line: l },
      { ...base, key: 'manual:1', bloco: 'variavel', name: 'Feira', categoryId: null, amountCents: 50, line: null },
      { ...base, key: 'var:mercado', bloco: 'variavel', name: 'Mercado', categoryId: 'mercado', amountCents: 900, line: null },
      { ...base, key: 'guard:reserva', bloco: 'guardado', name: 'Reserva', categoryId: 'reserva', amountCents: 500, line: null },
    ], '2026-12')
    expect(ls.map(x => [x.id, x.name, x.amountCents, x.grupo, x.installmentTotal])).toEqual([['l1', 'Sofá novo', 120, 'fixo', 5], ['ov:manual:1', 'Feira', 50, 'variavel', null]])
  })
})
