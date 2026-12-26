import { describe, expect, it } from 'vitest'
import { replay } from '../../domain/ledger'
import { buildPortfolio, type Portfolio } from '../../domain/portfolio'
import type { RfPosition } from '../../domain/records'
import { rfHoldings } from '../../domain/rendaFixa'
import type { Dividend, Trade } from '../../domain/types'
import { aportesPorMes, classLabel, comprasExterior, dividendsByMonth, investedByMonth, distribuirGanho, investidoEResultado, liquidoByMonth, moneyBuckets, passiveCoverage, pontosDoPeriodo, porAno, primeiroMes, recebidoByMonth, segmentSlices, serieAportes, soDoTipo, topPositions } from './build'

const trade = (o: Partial<Trade>): Trade => ({
  id: 't', noteId: 'n', seq: 1, broker: 'X', tradeDate: '2026-01-10', settleDate: '2026-01-12', side: 'C', assetType: 'Ação',
  ticker: 'AAAA3', qty: 10, priceCents: 1000, feesCents: 0, irrfCents: 0, ...o,
})

describe('investedByMonth', () => {
  it('custo da posição aberta no fim de cada mês; venda reduz pelo preço médio', () => {
    const trades = [
      trade({ id: 'a', noteId: 'n1', tradeDate: '2026-01-10', qty: 10, priceCents: 1000 }),
      trade({ id: 'b', noteId: 'n2', tradeDate: '2026-03-05', side: 'V', qty: 4, priceCents: 1500 }),
    ]
    expect(investedByMonth(trades, [], '2026-04', 4)).toEqual([
      { month: '2026-01', cents: 10_000 }, { month: '2026-02', cents: 10_000 },
      { month: '2026-03', cents: 6_000 }, { month: '2026-04', cents: 6_000 },
    ])
  })
  it('meses antes da primeira compra valem zero', () => {
    expect(investedByMonth([trade({})], [], '2026-02', 3).map(m => m.cents)).toEqual([0, 10_000, 10_000])
  })
})

describe('serieAportes', () => {
  const trades = [
    trade({ id: 'a', noteId: 'n1', tradeDate: '2026-01-10' }),
    trade({ id: 'e', noteId: 'n2', tradeDate: '2026-02-10', assetType: 'ETF RF', ticker: 'BBBB11', qty: 1, priceCents: 500 }),
    trade({ id: 'b', noteId: 'n3', tradeDate: '2026-03-10' }),
  ]
  const d = { trades, events: [], rfMoves: [], exterior: [] }

  it('bolsa sem ETF RF, que entra na renda fixa; total é a soma', () => {
    const r = serieAportes(d, '2026-03', 3)
    expect(r.bolsa).toEqual(investedByMonth(trades.filter(t => t.assetType !== 'ETF RF'), [], '2026-03', 3).map(m => m.cents))
    expect(r.rf).toEqual([0, 500, 500])
    expect(r.total).toEqual(r.bolsa.map((c, i) => c + r.rf[i]))
  })
  it('venda sai pelo valor vendido; o que ficou na renda fixa continua pelo custo', () => {
    const r = serieAportes({ ...d, trades: [...trades, trade({ id: 'v', noteId: 'n4', tradeDate: '2026-03-20', side: 'V', assetType: 'ETF RF', ticker: 'BBBB11', qty: 1, priceCents: 800 })], rfMoves: [
      { id: 'a', key: 'cdb', product: 'CDB', date: '2026-01-05', kind: 'aplicacao', qty: 2, valueCents: 4000, sourceKey: '' },
      { id: 'b', key: 'cdb', product: 'CDB', date: '2026-02-05', kind: 'saida', qty: 1, valueCents: 2600, sourceKey: '' },
      { id: 'c', key: 'cdb', product: 'CDB', date: '2026-02-06', kind: 'juros', qty: 0, valueCents: 90, sourceKey: '' },
    ] as Parameters<typeof serieAportes>[0]['rfMoves'] }, '2026-03', 3)
    expect(r.rf).toEqual([4000, 1400 + 500, 1400 - 300])
    expect(r.rfAplicado).toEqual([4000, 2000 + 500, 2000])
  })
  it('venda sem a compra no histórico fica de fora', () => {
    expect(liquidoByMonth([trade({ side: 'V' })], [], '2026-01', 1)[0].cents).toBe(0)
  })
})

describe('investidoEResultado', () => {
  it('patrimônio − (compras − vendas) = resultado, com o lucro já vendido', () => {
    const trades = [trade({ id: 'a', noteId: 'n1', feesCents: 100 }), trade({ id: 'v', noteId: 'n2', tradeDate: '2026-02-10', side: 'V', qty: 4, priceCents: 1500, feesCents: 50 })]
    const rfMoves = [
      { id: 'a', key: 'cdb', product: 'CDB', date: '2026-01-05', kind: 'aplicacao', qty: 2, valueCents: 4000, sourceKey: '' },
      { id: 'b', key: 'cdb', product: 'CDB', date: '2026-02-05', kind: 'saida', qty: 1, valueCents: 2600, sourceKey: '' },
    ] as Parameters<typeof investidoEResultado>[1]['rfMoves']
    // 6 ações a R$ 12 e um CDB que vale R$ 23
    const p = buildPortfolio(replay(trades, []).positions, [{ symbol: 'AAAA3.SA', priceCents: 1200, fetchedAt: '2026-03-01T12:00:00Z', source: 'yahoo' }], [], [], '2026-03-01',
      { rf: rfHoldings(rfMoves, [{ key: 'cdb', product: 'CDB', asOf: '2026-03-01', qty: 1, valueCents: 2300, appliedCents: null, issuer: null, indexer: null, maturity: null } as unknown as RfPosition]), crypto: [] })
    const r = investidoEResultado(p, { trades, events: [], rfMoves }, '2026-03')
    expect(p.totalValueCents).toBe(7200 + 2300)
    expect(r.investidoCents).toBe((10_100 - 5950) + (4000 - 2600))
    expect(r.resultadoCents).toBe(p.totalValueCents - r.investidoCents)
  })
})

describe('soDoTipo', () => {
  it('fica com o tipo pedido e segue a troca de ticker', () => {
    const dv = (id: string, ticker: string): Dividend => ({ id, ticker, kind: 'Rendimento', payDate: '2026-03-01', amountCents: 1, broker: null, source: 'manual', sourceKey: null })
    const events = [{ id: 'e', kind: 'mudanca_ticker', ticker: 'FFFF11', newTicker: 'GGGG11', date: '2026-02-01' }] as unknown as Parameters<typeof soDoTipo>[0]['events']
    const r = soDoTipo({ trades: [trade({}), trade({ id: 'f', assetType: 'FII', ticker: 'FFFF11' })], events, dividends: [dv('1', 'AAAA3'), dv('2', 'FFFF11'), dv('3', 'GGGG11')] }, 'FII')
    expect([r.trades.map(t => t.id), r.events.length, r.dividends.map(d => d.id)]).toEqual([['f'], 1, ['2', '3']])
  })
})

describe('gráfico do resultado', () => {
  it('proventos e juros acumulados, sem o que ainda vai ser pago', () => {
    const dv = (id: string, payDate: string, amountCents: number): Dividend => ({ id, ticker: 'AAAA3', kind: 'Dividendo', payDate, amountCents, broker: null, source: 'manual', sourceKey: null })
    const juros = [{ id: 'j', key: 'cdb', product: 'CDB', date: '2026-02-05', kind: 'juros', qty: 0, valueCents: 50, sourceKey: '' }] as Parameters<typeof recebidoByMonth>[1]
    expect(recebidoByMonth([dv('a', '2025-06-01', 100), dv('b', '2026-03-02', 30), dv('c', '2026-03-30', 999)], juros, '2026-03-10', 3)).toEqual([100, 150, 180])
  })
  it('ganho sem histórico cresce com o aplicado e termina no de hoje', () => {
    expect(distribuirGanho(600, [0, 1000, 2000, 3000])).toEqual([0, 100, 300, 600])
    expect(distribuirGanho(-600, [0, 0])).toEqual([0, -600])
  })
})

describe('dividendsByMonth', () => {
  const div = (o: Partial<Dividend>): Dividend => ({ id: 'd', ticker: 'AAAA3', kind: 'Dividendo', payDate: '2026-02-10', amountCents: 100, broker: null, source: 'manual', sourceKey: null, ...o })
  it('separa por tipo e zera meses vazios', () => {
    const r = dividendsByMonth([div({ amountCents: 100 }), div({ kind: 'JCP', amountCents: 50 }), div({ kind: 'Rendimento', payDate: '2026-04-01', amountCents: 70 }), div({ payDate: '2025-12-01' })], '2026-04', 3)
    expect(r).toEqual([
      { month: '2026-02', byKind: { Rendimento: 0, Dividendo: 100, JCP: 50 } },
      { month: '2026-03', byKind: { Rendimento: 0, Dividendo: 0, JCP: 0 } },
      { month: '2026-04', byKind: { Rendimento: 70, Dividendo: 0, JCP: 0 } },
    ])
  })
})

describe('topPositions', () => {
  it('mistura ações e manuais por valor, com % do patrimônio', () => {
    const p = {
      rows: [
        { ticker: 'AAAA3', assetType: 'Ação', valueCents: 30_000, varPct: 0.1 },
        { ticker: 'SEMCOT', assetType: 'FII', valueCents: null, varPct: null },
      ],
      manual: [
        { id: 'm1', name: 'CDB Teste', assetClass: 'renda_fixa', valueCents: 70_000 },
        { id: 'm2', name: 'Sem valor', assetClass: 'outro', valueCents: null },
      ],
      totalValueCents: 100_000,
    } as unknown as Portfolio
    expect(topPositions(p, 5)).toEqual([
      { name: 'CDB Teste', cls: 'Renda fixa', clsKey: 'renda_fixa', valueCents: 70_000, pct: 0.7, varPct: null, manual: true },
      { name: 'AAAA3', cls: 'Ação', clsKey: 'Ação', valueCents: 30_000, pct: 0.3, varPct: 0.1, manual: false },
    ])
    expect(topPositions(p, 1)).toHaveLength(1)
  })

  it('inclui títulos de renda fixa abertos e saldos de cripto', () => {
    const p = {
      rows: [], manual: [], totalValueCents: 100_000,
      rf: [
        { name: 'Tesouro Prefixado 2099', closed: false, valueCents: 60_000, gainPct: 0.05 },
        { name: 'CDB Encerrado', closed: true, valueCents: 0, gainPct: 0.1 },
      ],
      crypto: [{ asset: 'BTC', qty: 0.1, valueCents: 40_000, costCents: null }],
    } as unknown as Portfolio
    expect(topPositions(p, 5)).toEqual([
      { name: 'Tesouro Prefixado 2099', cls: 'Renda fixa', clsKey: 'renda_fixa', valueCents: 60_000, pct: 0.6, varPct: 0.05, manual: false },
      { name: 'BTC', cls: 'Cripto', clsKey: 'cripto', valueCents: 40_000, pct: 0.4, varPct: null, manual: false },
    ])
    expect(classLabel('exterior')).toBe('Exterior')
  })
})

describe('passiveCoverage', () => {
  it('média de proventos por mês sobre o gasto médio dos meses que têm gasto', () => {
    expect(passiveCoverage(78000, [400000, 0, 500000, 0, 0, 300000])).toEqual({ pct: 6500 / 400000, avgDividendsCents: 6500, avgSpentCents: 400000, gapCents: 393500 })
    expect(passiveCoverage(600000 * 12, [500000])).toMatchObject({ pct: 1.2, gapCents: 0 })
  })
  it('sem gasto registrado não calcula', () => expect(passiveCoverage(1000, [0, 0])).toBeNull())
})

describe('moneyBuckets', () => {
  const row = (ticker: string, assetType: string, valueCents: number, costCents: number) => ({ ticker, assetType, valueCents, costCents, varCents: valueCents - costCents })
  const p = {
    totalValueCents: 200_000,
    rows: [row('AAAA3', 'Ação', 60_000, 50_000), row('FIIA11', 'FII', 40_000, 40_000), row('ETFX11', 'ETF', 20_000, 22_000)],
    manual: [{ id: 'z', name: 'ZZZZ', assetClass: 'exterior', valueCents: 30_000, costCents: 24_000, usdCents: 5_500, usdCostCents: 5_000 },
      { id: 'd', name: 'Dólar', assetClass: 'dolar', valueCents: 10_000, costCents: null, usdCents: null, usdCostCents: null }],
    rf: [{ key: 'td', closed: false, valueCents: 30_000, investedCents: 27_000, gainCents: 3_000 }, { key: 'x', closed: false, valueCents: 10_000, investedCents: null, gainCents: null }],
    crypto: [],
  } as unknown as Portfolio

  it('bolsa soma as quatro classes; exterior em US$; só blocos com valor; notas', () => {
    const b = moneyBuckets(p, { cryptoAt: null, dollarCents: 542 })
    expect(b.map(x => x.key)).toEqual(['bolsa', 'renda_fixa', 'exterior', 'dolar'])
    expect(b[0]).toMatchObject({ label: 'Bolsa', valueCents: 120_000, pct: 0.6, gainCents: 8_000, note: 'ações, FIIs, ETFs, BDRs' })
    expect(b[0].gainPct).toBeCloseTo(8_000 / 112_000)
    expect(b[1]).toMatchObject({ valueCents: 40_000, gainCents: 3_000, note: '2 títulos' })
    expect(b[2]).toMatchObject({ usdGain: true, gainPct: 0.1, note: 'US$ 55,00' })
    expect(b[3]).toMatchObject({ gainCents: null, gainPct: null, note: 'dólar R$ 5,42' })
  })

  it('outros entra na faixa quando tem valor; plural certo de títulos', () => {
    const q = { ...p, manual: [...(p.manual as never[]), { id: 'o', name: 'Imóvel', assetClass: 'outro', valueCents: 50_000, costCents: null, usdCents: null, usdCostCents: null }], rf: [(p.rf as never[])[0]] } as unknown as Portfolio
    const b = moneyBuckets(q, { cryptoAt: null, dollarCents: null })
    expect(b.find(x => x.key === 'outro')).toMatchObject({ label: 'Outros', valueCents: 50_000 })
    expect(b.find(x => x.key === 'renda_fixa')?.note).toBe('1 título')
  })

  it('cripto da Binance mostra o horário do saldo', () => {
    const c = moneyBuckets({ ...p, crypto: [{ asset: 'BTC', qty: 0.1, valueCents: 5_000, costCents: null }] } as unknown as Portfolio, { cryptoAt: '2026-10-28T17:02:00Z', dollarCents: null })
    expect(c.find(x => x.key === 'cripto')?.note).toMatch(/^Binance, \d{2}:\d{2}$/)
  })
})

describe('segmentSlices', () => {
  const pos = (ticker: string, assetType: string, valueCents: number | null) => ({ ticker, assetType, valueCents })
  const p = { rows: [pos('FIIA11', 'FII', 60_000), pos('FIIB11', 'FII', 30_000), pos('FIIC11', 'FII', 10_000), pos('FIID11', 'FII', null), pos('AAAA3', 'Ação', 99_000)] } as unknown as Portfolio
  const segs = [{ symbol: 'FIIA11.SA', segment: 'Papel', source: 'manual' as const }, { symbol: 'FIIB11.SA', segment: 'Logística', source: 'yahoo' as const }, { symbol: 'FIIC11.SA', segment: null, source: 'yahoo' as const }]

  it('reparte só a classe pedida, sem segmento por último e quem não tem cotação fora', () => {
    expect(segmentSlices(p, 'FII', segs)).toEqual([
      { segment: 'Papel', valueCents: 60_000, pct: 0.6, targetPct: null, gapCents: null },
      { segment: 'Logística', valueCents: 30_000, pct: 0.3, targetPct: null, gapCents: null },
      { segment: null, valueCents: 10_000, pct: 0.1, targetPct: null, gapCents: null },
    ])
  })

  it('meta: quanto falta ou sobra no total de hoje; segmento só com meta entra com 0', () => {
    const s = segmentSlices(p, 'FII', segs, { Papel: 40, Logística: 40, 'Renda urbana': 20 })
    expect(s.map(x => [x.segment, x.gapCents])).toEqual([['Papel', -20_000], ['Logística', 10_000], ['Renda urbana', 20_000], [null, null]])
    expect(s.find(x => x.segment === 'Renda urbana')).toMatchObject({ valueCents: 0, pct: 0, targetPct: 20 })
  })
})

describe('período da evolução', () => {
  const compra = (tradeDate: string, qty: number, priceCents: number, o: object = {}) => ({ tradeDate, side: 'C', qty, priceCents, feesCents: 0, assetType: 'FII', ...o })
  const d = {
    trades: [compra('2024-11-10', 10, 1000), compra('2026-02-05', 5, 1000, { feesCents: 30 }), compra('2026-02-20', 5, 1000, { side: 'V' }), compra('2026-12-01', 1, 700, { assetType: 'ETF RF' })],
    rfMoves: [{ date: '2025-03-01', kind: 'aplicacao', valueCents: 4000 }, { date: '2025-04-01', kind: 'juros', valueCents: 99 }, { date: '2024-12-31', kind: 'aplicacao', valueCents: null }],
    exterior: [],
  } as unknown as Parameters<typeof primeiroMes>[0]

  it('começa na primeira compra; 5 anos corta quando há mais que isso', () => {
    expect(primeiroMes(d)).toBe('2024-11')
    expect(primeiroMes({ ...d, exterior: [{ date: '2023-05-02', cents: 1 }] })).toBe('2023-05')
    expect(primeiroMes({ trades: [], rfMoves: [], exterior: [] })).toBeNull()
    expect(pontosDoPeriodo('3m', '2024-11', '2026-12')).toEqual({ n: 4, doInicio: false })
    expect(pontosDoPeriodo('12m', '2026-11', '2026-12')).toEqual({ n: 13, doInicio: false })
    expect(pontosDoPeriodo('5a', '2024-11', '2026-12')).toEqual({ n: 26, doInicio: true })
    expect(pontosDoPeriodo('5a', '2018-01', '2026-12')).toEqual({ n: 61, doInicio: false })
    expect(pontosDoPeriodo('inicio', '2018-01', '2026-12')).toEqual({ n: 108, doInicio: true })
    expect(pontosDoPeriodo('inicio', null, '2026-12').n).toBe(2)
  })

  it('aportes já sem as vendas; a soma fecha com o investido', () => {
    const base = { events: [], rfMoves: [
      { id: 'a', key: 'cdb', product: 'CDB', date: '2025-12-01', kind: 'aplicacao', qty: 1, valueCents: 4000, sourceKey: '' },
      { id: 'b', key: 'cdb', product: 'CDB', date: '2026-02-01', kind: 'saida', qty: 1, valueCents: 4500, sourceKey: '' },
      { id: 'c', key: 'cdb2', product: 'CDB', date: '2026-02-01', kind: 'aplicacao', qty: 1, valueCents: 4500, sourceKey: '' },
    ] as Parameters<typeof serieAportes>[0]['rfMoves'] }
    const trades = [trade({ id: '1', tradeDate: '2025-11-10' }), trade({ id: '2', tradeDate: '2026-01-10', side: 'V', qty: 4, priceCents: 2000 })]
    const months = ['2025-11', '2025-12', '2026-01', '2026-02']
    const serie = serieAportes({ ...base, trades, exterior: [{ date: '2026-01-20', cents: 700 }] }, '2026-02', 4)
    const meses = aportesPorMes(serie, months, true)
    expect(meses).toEqual([
      { label: '2025-11', bolsa: 10_000, rf: 0, exterior: 0 }, { label: '2025-12', bolsa: 0, rf: 4000, exterior: 0 },
      { label: '2026-01', bolsa: -8000, rf: 0, exterior: 700 }, { label: '2026-02', bolsa: 0, rf: 0, exterior: 0 },
    ])
    expect(meses.reduce((s, m) => s + m.bolsa + m.rf + m.exterior, 0)).toBe(serie.total.at(-1))
    expect(porAno(meses)).toEqual([{ label: '2025', bolsa: 10_000, rf: 4000, exterior: 0 }, { label: '2026', bolsa: -8000, rf: 0, exterior: 700 }])
    expect(aportesPorMes(serie, months, false).map(m => m.label)).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('exterior: com data entra no mês; sem data fica de fora e é avisado; sem valor não conta, como no Patrimônio', () => {
    const m = (o: object) => ({ assetClass: 'exterior', valueCents: 100, costCents: 80, ...o })
    expect(comprasExterior({ manual: [m({ purchaseDate: '2026-01-20' }), m({ purchaseDate: null, costCents: 50 }), m({ valueCents: null, purchaseDate: '2026-01-20' }), m({ costCents: null }), m({ assetClass: 'outro' })] as never }))
      .toEqual({ exterior: [{ date: '2026-01-20', cents: 80 }], semDataCents: 50 })
  })
})
