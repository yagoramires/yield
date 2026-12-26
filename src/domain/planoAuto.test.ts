import { describe, expect, it } from 'vitest'
import type { BudgetLine, Category, IncomeSource, Txn } from './records'
import { autoItems, buildPlan, canEditMonth, groupItems, guardadoPorMes, guardadoStats, isPaused, lineKey, monthLines, overrideFor, overridesAt, resetFrom, sumItems, type PlanOverride } from './planoAuto'

const cat = (id: string, countsAsSpending = true, builtin = true): Category => ({ id, name: id, countsAsSpending, builtin, icon: null, color: null })
const line = (p: Partial<BudgetLine>): BudgetLine => ({ id: 'x', month: '2026-12', kind: 'saida', name: 'Aluguel', amountCents: 300000, recurring: true, position: 0, categoryId: 'moradia', installmentCurrent: null, installmentTotal: null, sourceId: null, sourceKey: null, grupo: 'fixo', ...p })
const ov = (p: Partial<PlanOverride>): PlanOverride => ({ key: 'var:mercado', fromMonth: '2026-12', onlyMonth: false, removed: false, amountCents: 100, name: null, categoryId: null, bloco: 'variavel', ...p })
const auto = () => autoItems([line({})], new Map([['mercado', 130000]]), new Map([['reserva', 50000]]), id => id ?? 'Sem categoria')

describe('lineKey', () => {
  it('fonte, sugestão sem o mês ou nome', () => {
    expect(lineKey(line({ sourceId: 's1', kind: 'entrada' }))).toBe('fonte:s1')
    expect(lineKey(line({ sourceKey: 'sub:a|NETFLIX@2026-12' }))).toBe('sub:a|NETFLIX')
    expect(lineKey(line({ name: 'Condomínio' }))).toBe('linha:saida:condominio')
  })
})

describe('monthLines', () => {
  const src: IncomeSource = { id: 's1', name: 'Salário', kind: 'fixo', grossCents: null, netCents: 1000000, dependents: 0, sourceKey: null, proLaborePct: 0, irpjPct: 0, inssPct: 0, contabilidadeCents: 0, outrosCents: 0, dasCents: 0 }
  it('mês gravado usa as linhas dele', () => {
    const o = { months: ['2026-12'], lines: [line({ id: 'a' }), line({ id: 'b', month: '2026-11' })], sources: [src] }
    expect(monthLines(o, '2026-12', () => []).map(l => l.id)).toEqual(['a'])
  })
  it('mês sem plano nasce do último: parcela avança, entra a fonte e as sugestões', () => {
    const o = { months: ['2026-11'], lines: [line({ month: '2026-11', name: 'Sofá', installmentCurrent: 1, installmentTotal: 3 }), line({ month: '2026-11', name: 'Cinema', recurring: false })], sources: [src] }
    const ls = monthLines(o, '2027-01', () => [{ key: 'sub:x@2027-01', reason: 'assinatura', name: 'Spotify', amountCents: 2190, categoryId: 'assinaturas', installmentCurrent: null, installmentTotal: null, recurring: true }])
    expect(ls.map(l => [l.name, l.installmentCurrent, l.month])).toEqual([['Sofá', 3, '2027-01'], ['Salário', null, '2027-01'], ['Spotify', null, '2027-01']])
  })
})

describe('buildPlan', () => {
  it('sem ajuste é o automático', () => {
    const p = buildPlan(auto(), [], '2026-12')
    expect(p.map(i => [i.key, i.bloco, i.amountCents])).toEqual([['linha:saida:aluguel', 'fixo', 300000], ['var:mercado', 'variavel', 130000], ['guard:reserva', 'guardado', 50000]])
  })
  it('ajuste de linha automática que acabou não a traz de volta; a linha criada pela pessoa segue', () => {
    const os = [ov({ key: 'parc:c|sofa|10|100', bloco: 'fixo', name: 'Sofá' }), ov({ key: 'manual:1', bloco: 'fixo', name: 'Diarista' })]
    expect(buildPlan([], os, '2027-03').map(i => i.name)).toEqual(['Diarista'])
  })
  it('ajuste vale do mês dele em diante e não muda os anteriores', () => {
    const os = [ov({ amountCents: 90000 })]
    expect(buildPlan(auto(), os, '2026-11').find(i => i.key === 'var:mercado')!.amountCents).toBe(130000)
    const dez = buildPlan(auto(), os, '2027-03').find(i => i.key === 'var:mercado')!
    expect([dez.amountCents, dez.edited, dez.since]).toEqual([90000, 'diante', '2026-12'])
  })
  it('"só este mês" vale só nele e ganha do ajuste valendo', () => {
    const os = [ov({ amountCents: 90000 }), ov({ fromMonth: '2027-01', onlyMonth: true, amountCents: 200000 })]
    const at = (m: string) => buildPlan(auto(), os, m).find(i => i.key === 'var:mercado')!.amountCents
    expect([at('2026-12'), at('2027-01'), at('2027-02')]).toEqual([90000, 200000, 90000])
  })
  it('remove linha e cria linha nova', () => {
    const os = [ov({ key: 'linha:saida:aluguel', removed: true, bloco: 'fixo' }), ov({ key: 'manual:1', name: 'Diarista', categoryId: 'moradia', amountCents: 40000, bloco: 'fixo' })]
    const p = buildPlan(auto(), os, '2026-12')
    expect(p.map(i => i.key)).toEqual(['var:mercado', 'guard:reserva', 'manual:1'])
    expect(p.at(-1)!.name).toBe('Diarista')
  })
  it('objetivo com meta zerada fica pausado', () => {
    const p = buildPlan(auto(), [ov({ key: 'guard:reserva', amountCents: 0, bloco: 'guardado' })], '2026-12')
    expect(isPaused(p.find(i => i.key === 'guard:reserva')!)).toBe(true)
  })
})

describe('overrideFor e resetFrom', () => {
  it('grava a linha inteira com o que mudou', () => {
    const it0 = auto()[1]
    expect(overrideFor(it0, '2027-01', true, { amountCents: 5 })).toEqual({ key: 'var:mercado', fromMonth: '2027-01', onlyMonth: true, removed: false, bloco: 'variavel', name: 'mercado', categoryId: 'mercado', amountCents: 5 })
  })
  it('voltar ao automático neutraliza o ajuste antigo só dali em diante', () => {
    const os = [ov({ fromMonth: '2026-10', amountCents: 1 }), ov({ fromMonth: '2026-12', onlyMonth: true, amountCents: 2 })]
    const r = resetFrom(os, '2026-12')
    expect(r.deleteFrom).toBe('2026-12')
    const after = [os[0], ...r.add]
    expect(buildPlan(auto(), after, '2026-11').find(i => i.key === 'var:mercado')!.amountCents).toBe(1)
    const dez = buildPlan(auto(), after, '2026-12').find(i => i.key === 'var:mercado')!
    expect([dez.amountCents, dez.edited]).toEqual([130000, null])
    expect(overridesAt(after, '2027-05').get('var:mercado')!.fromMonth).toBe('2026-12')
  })
  it('só edita do mês corrente em diante', () => {
    expect([canEditMonth('2026-11', '2026-12-24'), canEditMonth('2026-12', '2026-12-24'), canEditMonth('2027-01', '2026-12-24')]).toEqual([false, true, true])
  })
})

describe('groupItems', () => {
  it('categoria › sub com somas que batem e Parcelas no fim', () => {
    const items = autoItems([
      line({ name: 'Aluguel', categoryId: 'aluguel', amountCents: 300000 }), line({ name: 'Luz', categoryId: 'energia', amountCents: 20000 }),
      line({ name: 'Geladeira', categoryId: 'casa', amountCents: 42000, installmentCurrent: 8, installmentTotal: 10 }), line({ name: 'Pix', categoryId: null, amountCents: 1000 }),
    ], new Map(), new Map(), () => '')
    const gs = groupItems(items, [{ id: 'moradia', name: 'Moradia', parentId: null }, { id: 'aluguel', name: 'Aluguel', parentId: 'moradia' }, { id: 'energia', name: 'Energia', parentId: 'moradia' }, { id: 'casa', name: 'Casa', parentId: null }])
    expect(gs.map(g => [g.name, g.totalCents, g.subs.map(s => s.name)])).toEqual([['Moradia', 320000, ['Aluguel', 'Energia']], ['Sem categoria', 1000, ['Sem categoria']], ['Parcelas', 42000, ['Casa']]])
    expect(gs.reduce((s, g) => s + g.totalCents, 0)).toBe(sumItems(items))
  })
})

describe('guardado', () => {
  const t = (date: string, amountCents: number, description = 'Aplicação CDB', id = date + amountCents): Txn => ({ id, accountId: 'a', date, description, amountCents, pending: false, installment: null, operationType: null, fingerprint: id, sourceKey: id })
  const txns = [t('2026-09-05', -30000), t('2026-10-05', -30000), t('2026-11-05', -30000), t('2026-11-20', 10000, 'Resgate CDB'), t('2026-11-30', 500, 'Rendimento'), t('2026-12-05', -50000), t('2026-12-06', -999, 'Mercado')]
  const c = (x: Txn) => (/mercado/i.test(x.description) ? cat('mercado') : cat('reserva', false, false))
  it('soma o que saiu menos o resgate, sem rendimento e só de guardado', () => {
    const by = guardadoPorMes(txns, c, x => !x.countsAsSpending)
    expect(Object.fromEntries(by.get('reserva')!)).toEqual({ '2026-09': 30000, '2026-10': 30000, '2026-11': 20000, '2026-12': 50000 })
    expect(by.has('mercado')).toBe(false)
    expect(guardadoStats(by.get('reserva'), '2026-12')).toEqual({ monthCents: 50000, avgCents: 26667, totalCents: 130000 })
    expect(guardadoStats(undefined, '2026-12')).toEqual({ monthCents: 0, avgCents: 0, totalCents: 0 })
  })
  it('caixinha marcada como reserva (RDB do Nubank) não conta como guardado', () => {
    const by = guardadoPorMes([t('2026-12-03', -150000, 'Aplicação RDB'), t('2026-12-20', 45000, 'Resgate RDB'), t('2026-12-23', -800000, 'Transferência enviada pelo Pix|NOMAD')], () => cat('investimento', false), () => true, new Set(['rdb']))
    expect(Object.fromEntries(by.get('investimento')!)).toEqual({ '2026-12': 800000 })
  })
})
