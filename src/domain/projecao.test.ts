import { describe, expect, it } from 'vitest'
import { aporteMedio, inflacaoAnual, LIMITE_MESES, META_PADRAO_CENTS, projecao, taxaReal, TAXA_PADRAO } from './projecao'

const base = { inicialCents: 0, aporteCents: 0, taxaAnual: 0, metaCents: 12_000 }

describe('projecao', () => {
  it('padrões: 10% ao ano, meta de um milhão, limite de 100 anos', () => {
    expect([TAXA_PADRAO, META_PADRAO_CENTS, LIMITE_MESES]).toEqual([0.10, 100_000_000, 1200])
  })
  it('inicial na meta ou acima já está atingida', () => {
    expect(projecao({ ...base, inicialCents: 12_000 })).toEqual({ resultado: { tipo: 'atingida' }, serie: [{ ano: 0, cents: 12_000 }] })
  })
  it('sem aporte nem taxa nunca chega', () => {
    expect(projecao({ ...base, inicialCents: 500 }).resultado).toEqual({ tipo: 'nunca' })
  })
  it('sem aporte e sem patrimônio o rendimento não ajuda: nunca chega', () => {
    expect(projecao({ ...base, taxaAnual: 0.1 }).resultado).toEqual({ tipo: 'nunca' })
    expect(projecao({ ...base, inicialCents: -5, taxaAnual: 0.1 }).resultado).toEqual({ tipo: 'nunca' })
  })
  it('só aporte chega em meta/aporte meses', () => {
    expect(projecao({ ...base, aporteCents: 1000 })).toEqual({ resultado: { tipo: 'chega', meses: 12 }, serie: [{ ano: 0, cents: 0 }, { ano: 1, cents: 12_000 }] })
  })
  it('chegada no meio do ano fecha a série no fim daquele ano', () => {
    const r = projecao({ ...base, aporteCents: 1000, metaCents: 30_000 })
    expect(r.resultado).toEqual({ tipo: 'chega', meses: 30 })
    expect(r.serie.map(p => p.cents)).toEqual([0, 12_000, 24_000, 36_000])
  })
  it('taxa anual é efetiva: 1.000 vira 1.100 em 12 meses', () => {
    const { serie } = projecao({ ...base, inicialCents: 100_000, taxaAnual: 0.10, metaCents: 1_000_000 })
    expect(Math.abs(serie[1].cents - 110_000)).toBeLessThanOrEqual(1)
  })
  it('passa de 100 anos: limite, com um ponto por ano', () => {
    const r = projecao({ ...base, aporteCents: 1, metaCents: 1e9 })
    expect(r.resultado).toEqual({ tipo: 'limite' })
    expect(r.serie).toHaveLength(101)
    expect(r.serie.at(-1)).toEqual({ ano: 100, cents: 1200 })
  })
})

describe('inflação', () => {
  it('média ao ano composta; menos de 12 meses não dá média', () => {
    expect(inflacaoAnual(Array(12).fill(1))).toBeCloseTo(0.126825, 6)
    expect(inflacaoAnual(Array(120).fill(1))).toBeCloseTo(0.126825, 6)
    expect(inflacaoAnual(Array(11).fill(1))).toBeNull()
  })
  it('taxa real é a divisão, não a subtração', () => {
    expect(taxaReal(0.10, 0.05)).toBeCloseTo(0.047619, 6)
  })
  it('chegar na meta em dinheiro de hoje é chegar na meta corrigida com o aporte corrigido', () => {
    const i = { inicialCents: 5_000_000, aporteCents: 200_000, taxaAnual: 0.10, metaCents: 100_000_000 }, inflacao = 0.05
    const r = projecao({ ...i, taxaAnual: taxaReal(0.10, inflacao) }).resultado
    const taxa = 1.10 ** (1 / 12), infl = 1.05 ** (1 / 12)
    let valor = i.inicialCents, meses = 0
    while (valor < i.metaCents * infl ** meses) { meses++; valor = valor * taxa + i.aporteCents * infl ** meses }
    expect(r).toEqual({ tipo: 'chega', meses })
    expect(meses).toBeGreaterThan((projecao(i).resultado as { meses: number }).meses)
  })
  it('sem aporte e perdendo da inflação nunca chega', () => {
    expect(projecao({ ...base, inicialCents: 500, taxaAnual: taxaReal(0.03, 0.05) }).resultado).toEqual({ tipo: 'nunca' })
  })
})

describe('aporteMedio', () => {
  it('média dos últimos 12 meses', () => {
    expect(aporteMedio(Array.from({ length: 13 }, (_, i) => i * 1000))).toBe(1000)
  })
  it('só olha os últimos 13 pontos', () => {
    expect(aporteMedio([1, 500_000, ...Array.from({ length: 13 }, (_, i) => i * 1000)])).toBe(1000)
  })
  it('série que cai dá zero', () => {
    expect(aporteMedio([5000, 4000, 3000])).toBe(0)
  })
  it('menos de 12 meses: conta desde o zero antes do primeiro valor', () => {
    expect(aporteMedio([0, 0, 0, 0, 0, 0, 0, 0, 0, 1000, 2000, 3000, 4000])).toBe(1000)
  })
  it('sem histórico útil dá zero', () => {
    for (const s of [[], [0, 0, 0], [1000]]) expect(aporteMedio(s)).toBe(0)
  })
})
