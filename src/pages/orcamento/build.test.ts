import { describe, expect, it } from 'vitest'
import type { GastosData } from '../../db/gastosRepo'
import type { OrcamentoData } from '../../db/orcamentoRepo'
import { potesDoMes } from '../../domain/potes'
import type { BudgetLine, Txn } from '../../domain/records'
import { contaDaSobra, contaDoSaldo, modeloDoMes, monthProgress, pace, planLines, resultadoDoMes } from './build'

describe('monthProgress', () => {
  it('dia 15 de um mês de 30 é metade', () => expect(monthProgress('2026-09', '2026-09-15')).toBeCloseTo(0.5))
  it('mês passado é 1 e futuro é 0', () => {
    expect(monthProgress('2026-08', '2026-09-15')).toBe(1)
    expect(monthProgress('2026-10', '2026-09-15')).toBe(0)
  })
})

it('resultado do mês: sobra dos gastos e o que fica depois de guardar', () =>
  expect(resultadoDoMes({ ent: 10000, fix: 2000, var: 5000, guard: 9000 })).toEqual({ antes: 3000, fim: -6000 }))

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

describe('modeloDoMes', () => {
  const c = (id: string, planKind: 'fixo' | 'variavel' | 'guardado') => ({ id, name: id, countsAsSpending: planKind !== 'guardado', builtin: false, icon: null, color: null, planKind, parentId: null })
  const categories = [c('casa', 'fixo'), c('mercado', 'variavel'), c('reserva', 'guardado')]
  const t = (id: string, date: string, description: string, amountCents: number): Txn =>
    ({ id, accountId: 'c1', date, description, amountCents, pending: false, installment: null, operationType: null, fingerprint: id, sourceKey: id })
  const de: Record<string, string> = { aluguel: 'casa', conserto: 'casa', feira: 'mercado', feiraAntes: 'mercado', poupa: 'reserva', poupaAntes: 'reserva' }
  const txns = [
    t('feiraAntes', '2026-11-10', 'FEIRA', -30000), t('poupaAntes', '2026-11-10', 'CAIXINHA', -60000),
    t('aluguel', '2026-12-05', 'ALUGUEL', -210000), t('conserto', '2026-12-06', 'ENCANADOR', -15000), t('feira', '2026-12-07', 'FEIRA', -12000),
    t('poupa', '2026-12-08', 'CAIXINHA', -50000), t('semCat', '2026-12-09', 'LOJA X', -700),
  ]
  const aluguel: BudgetLine = { id: 'l1', month: '2026-12', kind: 'saida', name: 'Aluguel', amountCents: 200000, recurring: true, position: 0, categoryId: 'casa', installmentCurrent: null, installmentTotal: null, sourceId: null, sourceKey: null, grupo: 'fixo' }
  const m = modeloDoMes({
    data: { months: ['2026-12'], lines: [aluguel], dismissed: [], sources: [], goals: [], fixedCategories: [], reservas: [], reservaLinks: {} } satisfies OrcamentoData,
    plano: { overrides: [], targets: {}, potes: {} }, bens: [], month: '2026-12', today: '2026-12-15',
    gastos: { data: { txns, categories, accounts: [], ownerNames: [], companyNames: [] } as unknown as GastosData, categorize: x => categories.find(k => k.id === de[x.id]) ?? null, subscriptions: [], purchases: [] },
  })

  it('cada real do mês entra uma vez: o fixo pago, o fixo fora do plano, o variável (com o sem categoria) e o guardado', () => {
    expect(m.real$).toEqual({ ent: 0, fix: 225000, var: 12700, guard: 50000 })
    expect(m.plan$).toMatchObject({ ent: 0, fix: 200000 })
    expect(m.semCat.map(x => x.id)).toEqual(['semCat'])
  })
  it('os potes somam o mesmo que os cards', () => {
    const potes = potesDoMes(m.linhas, m.cats, {})
    expect(potes.reduce((s, p) => s + p.realizadoCents, 0)).toBe(m.real$.fix + m.real$.var + m.real$.guard)
    expect(potes.reduce((s, p) => s + (p.planejadoCents ?? 0), 0)).toBe(m.plan$.fix + m.plan$.var + m.plan$.guard)
  })
})
