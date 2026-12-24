import { describe, expect, it } from 'vitest'
import { dividirAporte, sugerirAporte } from './aporte'
import type { Portfolio } from './portfolio'

describe('dividirAporte', () => {
  it('exemplo da spec: RF 800, Ação 200, metas 50/50, aporte 200 → Ação 200', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 80000, weight: 50 }, { key: 'Ação', currentCents: 20000, weight: 50 }], 20000)
    expect(r.get('Ação')).toBe(20000); expect(r.has('renda_fixa')).toBe(false)
  })
  it('pesos diferentes: A {0, peso 2}, B {0, peso 1}, aporte 300 → 200 e 100', () => {
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 2 }, { key: 'B', currentCents: 0, weight: 1 }], 300)
    expect(r.get('A')).toBe(200); expect(r.get('B')).toBe(100)
  })
  it('proporcional à falta quando Σfaltas > aporte: A {0}, B {300}, C {0}, pesos iguais, aporte 150 → A 75, C 75', () => {
    // total 450, alvo 150 cada, faltas 150/0/150 = 300 > 150
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 1 }, { key: 'B', currentCents: 300, weight: 1 }, { key: 'C', currentCents: 0, weight: 1 }], 150)
    expect(r.get('A')).toBe(75); expect(r.get('C')).toBe(75); expect(r.has('B')).toBe(false)
  })
  it('soma exata em centavos com divisão que não fecha (aporte 100, três faltas iguais) → 34/33/33', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }, { key: 'b', currentCents: 0, weight: 1 }, { key: 'c', currentCents: 0, weight: 1 }], 100)
    expect([...r.values()].reduce((s, v) => s + v, 0)).toBe(100)
    expect(Object.fromEntries(r)).toEqual({ a: 34, b: 33, c: 33 }) // empate: ordem da chave
  })
  it('centavo que sobra vai para a maior falta, não para a primeira chave', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }, { key: 'b', currentCents: 0, weight: 2 }], 100)
    expect(Object.fromEntries(r)).toEqual({ a: 33, b: 67 })
  })
  it('parte inteira exata não perde centavo por float', () => {
    const r = dividirAporte([[0, 10], [475, 5], [0, 8], [827, 7], [0, 8]].map(([currentCents, weight], i) => ({ key: `k${i}`, currentCents, weight })), 65)
    expect(Object.fromEntries(r)).toEqual({ k0: 25, k2: 20, k4: 20 })
  })
  it('metas que somam 80% são normalizadas: 40/40 divide como 50/50', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 40 }, { key: 'b', currentCents: 0, weight: 40 }], 100)
    expect(Object.fromEntries(r)).toEqual({ a: 50, b: 50 })
  })
  it('custo fracionado em centavos não estoura', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 100.4, weight: 1 }, { key: 'b', currentCents: 0, weight: 1 }], 100)
    expect(Object.fromEntries(r)).toEqual({ b: 100 })
  })
  it('item de peso 0 entra no total mas não recebe', () => {
    const r = dividirAporte([{ key: 'dolar', currentCents: 50000, weight: 0 }, { key: 'Ação', currentCents: 0, weight: 100 }], 10000)
    expect(r.get('Ação')).toBe(10000); expect(r.has('dolar')).toBe(false)
  })
  it('item acima da meta não recebe: RF 900 peso 50, Ação 100 peso 50, aporte 100 → Ação 100', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 900, weight: 50 }, { key: 'Ação', currentCents: 100, weight: 50 }], 100)
    expect(r.get('Ação')).toBe(100); expect(r.has('renda_fixa')).toBe(false)
  })
  it('sem nenhum peso > 0 devolve mapa vazio', () => {
    expect(dividirAporte([{ key: 'a', currentCents: 100, weight: 0 }], 500).size).toBe(0)
  })
  it('aporte 0 devolve mapa vazio', () => { expect(dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }], 0).size).toBe(0) })
})

describe('sugerirAporte', () => {
  const row = (ticker: string, assetType: string, priceCents: number | null, qty = 0, costCents = 0) =>
    ({ ticker, assetType, qty: qty || 1, costCents, priceCents, valueCents: priceCents === null ? null : priceCents * qty })
  const P = (rows: ReturnType<typeof row>[] = [], o: object = {}) => ({ rows, manual: [], rf: [], crypto: [], totalValueCents: 0, ...o } as unknown as Portfolio)
  const td = (valueCents: number) => ({ rf: [{ key: 'td:x', name: 'Tesouro', closed: false, valueCents, investedCents: valueCents, gainCents: 0 }] })
  const run = (p: Portfolio, metas: Parameters<typeof sugerirAporte>[1], amount: number, notas: [string, number | null][] = []) => sugerirAporte(p, metas, new Map(notas), amount)
  const soma = (s: ReturnType<typeof sugerirAporte>) => [...s.classes.map(c => c.valorCents), ...s.naoAlocado.map(n => n.cents)].reduce((a, b) => a + b, 0)
  const classe = (s: ReturnType<typeof sugerirAporte>, k: string) => s.classes.find(c => c.key === k)!

  it('soma exata: classes + não alocado = aporte', () => {
    const s = run(P([row('AAAA3', 'Ação', 333, 7), row('FIIA11', 'FII', 101, 3)], td(1000)), { renda_fixa: 50, Ação: 30, FII: 20 }, 10007)
    expect(s.classes).toHaveLength(3)
    expect(soma(s)).toBe(10007)
    expect(s.classes.reduce((a, c) => a + c.pctDepois, 0)).toBeCloseTo(1)
  })
  it('classe com meta e sem posição vai para naoAlocado sem_posicao', () => {
    const s = run(P([], td(900)), { renda_fixa: 90, cripto: 10 }, 100)
    expect(s.naoAlocado).toEqual([{ key: 'cripto', motivo: 'sem_posicao', cents: 100 }])
    expect(s.classes.map(c => c.key)).toEqual(['renda_fixa'])
  })
  it('título aberto sem valor entra pelo aplicado em renda_fixa e marca porCusto', () => {
    const rf = [{ key: 'td:x', name: 'Tesouro', closed: false, valueCents: null, appliedCents: 7000, investedCents: 7000, gainCents: null }]
    const s = run(P([], { rf }), { renda_fixa: 100 }, 1000)
    expect(classe(s, 'renda_fixa')).toMatchObject({ atualCents: 7000, porCusto: true })
  })
  it('posição sem cotação entra pelo custo no nível 1 e marca porCusto', () => {
    const s = run(P([row('AAAA3', 'Ação', null, 0, 50000)]), { Ação: 100 }, 100)
    expect(classe(s, 'Ação')).toMatchObject({ atualCents: 50000, porCusto: true, pctAtual: 1 })
  })
  it('cripto e manual sem cotação também entram pelo custo', () => {
    const s = run(P([], {
      crypto: [{ asset: 'BTC', qty: 1, valueCents: null, costCents: 3000 }, { asset: 'ETH', qty: 1, valueCents: null, costCents: null }],
      manual: [{ id: 'd', name: 'Dólar', assetClass: 'dolar', valueCents: null, costCents: 1000, usdCents: null, usdCostCents: null }],
    }), { cripto: 100 }, 100)
    expect(classe(s, 'cripto')).toMatchObject({ atualCents: 3000, porCusto: true })
    expect(classe(s, 'dolar')).toMatchObject({ atualCents: 1000, porCusto: true })
  })
  it('nível 2 sem nenhuma nota: pesos iguais entre os ativos com cotação', () => {
    const s = run(P([row('A11', 'FII', 100), row('B11', 'FII', 100), row('C11', 'FII', null)]), { FII: 100 }, 1000)
    expect(classe(s, 'FII').ativos.map(a => [a.ticker, a.valorCents, a.elegivel])).toEqual([['A11', 500, 'ok'], ['B11', 500, 'ok'], ['C11', 0, 'sem_cotacao']])
  })
  it('ETF ignora nota', () => {
    const s = run(P([row('X11', 'ETF', 1), row('Y11', 'ETF', 1)]), { ETF: 100 }, 100, [['X11', 5]])
    expect(classe(s, 'ETF').ativos.map(a => a.valorCents)).toEqual([50, 50])
  })
  it('nível 2 com nota: só nota > 0 recebe, os outros ficam fora do total', () => {
    const rows = [row('A', 'Ação', 100, 3), row('B', 'Ação', 100), row('C', 'Ação', 100, 50), row('D', 'Ação', 100, 50)]
    const s = run(P(rows), { Ação: 100 }, 400, [['A', 3], ['B', 1], ['C', null], ['D', -2]])
    expect(classe(s, 'Ação').ativos.map(a => [a.valorCents, a.elegivel])).toEqual([[225, 'ok'], [175, 'ok'], [0, 'sem_nota'], [0, 'nota_baixa']])
  })
  it.each([
    ['sem cotação', null, []],
    ['nota ≤ 0', 100, [['A', 0]] as [string, number][]],
  ])('classe sem ativo elegível (%s) vai inteira para sem_elegivel', (_, price, notas) => {
    const s = run(P([row('A', 'Ação', price)]), { Ação: 100 }, 500, notas)
    expect(s.naoAlocado).toEqual([{ key: 'Ação', motivo: 'sem_elegivel', cents: 500 }])
    expect(classe(s, 'Ação')).toMatchObject({ valorCents: 0, depoisCents: 0, sobraCotasCents: 0 })
  })
  it('cotas inteiras e sobra fecham a conta', () => {
    const c = classe(run(P([row('A', 'Ação', 1000)]), { Ação: 100 }, 2500), 'Ação')
    expect(c.ativos[0]).toMatchObject({ valorCents: 2500, cotas: 2 })
    expect(c.sobraCotasCents).toBe(500)
  })
  it.each([[{}], [{ Ação: 0, FII: 0 }]])('metas vazias ou zeradas (%o) → sem_metas', metas => {
    const s = run(P([row('A', 'Ação', 100, 1)]), metas, 700)
    expect(s.naoAlocado).toEqual([{ key: null, motivo: 'sem_metas', cents: 700 }])
    expect(soma(s)).toBe(700)
  })
  it('carteira vazia com metas → tudo sem_posicao, sem NaN', () => {
    const s = run(P(), { renda_fixa: 60, Ação: 40 }, 1000)
    expect(s.classes).toEqual([])
    expect(s.naoAlocado.map(n => n.motivo)).toEqual(['sem_posicao', 'sem_posicao'])
    expect(soma(s)).toBe(1000)
  })
  it('patrimônio e aporte zero não geram NaN', () => {
    const s = run(P([row('A', 'Ação', null)]), { Ação: 100 }, 0)
    expect(classe(s, 'Ação')).toMatchObject({ pctAtual: 0, pctDepois: 0 })
    expect(s.naoAlocado).toEqual([])
  })
})
