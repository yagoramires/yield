import type { Portfolio } from '../../domain/portfolio'
import { bySegment, carteiraClasses, carteiraItems, composicao, comPrevidencia, duplicates, groupRf, NO_SEGMENT, pickClass, rfGroup, type Item } from './build'

const row = (ticker: string, assetType: string, valueCents: number | null, costCents: number) => ({ ticker, assetType, valueCents, costCents, varCents: valueCents === null ? null : valueCents - costCents })
const man = (id: string, assetClass: string, valueCents: number | null, o: object = {}) => ({ id, name: id, assetClass, valueCents, costCents: null, usdCents: null, usdCostCents: null, ...o })
const P = (o: Partial<Portfolio>): Portfolio => ({ rows: [], manual: [], rf: [], crypto: [], totalValueCents: 0, ...o } as unknown as Portfolio)

const p = P({
  totalValueCents: 100_000,
  rows: [row('AAAA3', 'Ação', 30_000, 25_000), row('BBBB4', 'Ação', 20_000, 22_000), row('FIIA11', 'FII', null, 9_000)] as never,
  manual: [man('Dólar à vista', 'dolar', 10_000), man('ZZZZ', 'exterior', 15_000, { costCents: 12_000, usdCents: 3_000, usdCostCents: 2_400 })] as never,
  rf: [{ key: 'td:x', name: 'Tesouro Prefixado 2099', closed: false, valueCents: 20_000, investedCents: 18_000, gainCents: 2_000 }, { key: 'rf:y', closed: true, valueCents: 0, investedCents: 1_000, gainCents: 100 }] as never,
  crypto: [{ asset: 'BTC', qty: 0.1, valueCents: 5_000, costCents: null }] as never,
})

test('classes por valor, com %, resultado e o que está sem cotação', () => {
  const list = carteiraClasses(p)
  expect(list.map(c => c.key)).toEqual(['Ação', 'renda_fixa', 'exterior', 'dolar', 'cripto', 'FII'])
  expect(list[0]).toMatchObject({ label: 'Ações', valueCents: 50_000, pct: 0.5, gainCents: 3_000, count: 2, missingQuotes: 0 })
  expect(list[0].gainPct).toBeCloseTo(3_000 / 47_000)
  expect(list.find(c => c.key === 'renda_fixa')).toMatchObject({ valueCents: 20_000, gainCents: 2_000, count: 1 })
  expect(list.find(c => c.key === 'exterior')).toMatchObject({ usdGain: true, gainCents: 3_000, gainPct: 0.25 })
  expect(list.find(c => c.key === 'dolar')).toMatchObject({ gainCents: null, gainPct: null })
  expect(list.find(c => c.key === 'FII')).toMatchObject({ valueCents: 0, count: 1, missingQuotes: 1 })
})

test('patrimônio zero não divide por zero', () => {
  expect(carteiraClasses(P({ rows: [row('FIIA11', 'FII', null, 9_000)] as never }))[0].pct).toBe(0)
})

test('classe pedida, bolsa = maior da bolsa, e a maior quando a pedida não existe', () => {
  const list = carteiraClasses(p)
  expect(pickClass(list, 'exterior')).toBe('exterior')
  expect(pickClass(list, 'bolsa')).toBe('Ação')
  expect(pickClass(list, 'BDR')).toBe('Ação')
  expect(pickClass(list, null)).toBe('Ação')
  expect(pickClass([], 'bolsa')).toBeNull()
})

test('ETF de renda fixa entra na classe Renda fixa', () => {
  const list = carteiraClasses(P({ totalValueCents: 10_000, rows: [row('ABCD11', 'ETF RF', 10_000, 9_000)] as never }))
  expect(list).toMatchObject([{ key: 'renda_fixa', valueCents: 10_000, gainCents: 1_000, count: 1 }])
})

describe('rfGroup e groupRf', () => {
  it('lê o tipo pelo nome', () => {
    expect(['Tesouro Selic 2031', 'CDB PICPAY BANK', 'LCA BTG', 'DEBENTURE XPTO', 'Fundo DI'].map(rfGroup)).toEqual(['Tesouro', 'CDB', 'LCA', 'Debêntures', 'Outros'])
  })
  it('ordena ETF, Tesouro, siglas, Outros e soma valor e resultado', () => {
    const g = groupRf([
      { group: 'CDB', valueCents: 1_100, gainCents: 100, node: 'c1' }, { group: 'Outros', valueCents: 500, gainCents: null, node: 'o' },
      { group: 'Tesouro', valueCents: 2_200, gainCents: 200, node: 't' }, { group: 'ETF', valueCents: null, gainCents: null, node: 'e' },
      { group: 'CDB', valueCents: 1_000, gainCents: 0, node: 'c2' },
    ])
    expect(g.map(x => [x.label, x.valueCents, x.gainCents, x.nodes])).toEqual([['ETF', 0, null, ['e']], ['Tesouro', 2_200, 200, ['t']], ['CDB', 2_100, 100, ['c1', 'c2']], ['Outros', 500, null, ['o']]])
    expect(g[2].gainPct).toBeCloseTo(100 / 2_000)
  })
})

it('segmentos: maior grupo primeiro e "Sem segmento" por último', () => {
  const g = groupRf([
    { group: NO_SEGMENT, valueCents: 9_000, gainCents: null, node: 'x' }, { group: 'Logística', valueCents: 1_000, gainCents: 10, node: 'l' },
    { group: 'Papel', valueCents: 2_000, gainCents: -20, node: 'p1' }, { group: 'Papel', valueCents: 500, gainCents: 0, node: 'p2' },
  ], bySegment, true)
  expect(g.map(x => [x.label, x.valueCents])).toEqual([['Papel', 2_500], ['Logística', 1_000], [NO_SEGMENT, 9_000]])
})

const asset = (id: string, assetClass: string) => ({ id, name: id, assetClass, currency: 'BRL', costCents: null, quoteSymbol: null, quantity: null, valueCents: 1, updatedAt: '2026-01-01', sourceKey: null }) as never

test('itens: cada fonte vira um ativo com classe, valor e resultado (exterior em US$)', () => {
  const items = carteiraItems(p, [asset('Dólar à vista', 'dolar'), asset('ZZZZ', 'exterior')])
  expect(items.map(i => [i.id, i.cls, i.valueCents, i.gainCents])).toEqual([
    ['b:AAAA3', 'Ação', 30_000, 5_000], ['b:BBBB4', 'Ação', 20_000, -2_000], ['b:FIIA11', 'FII', null, null],
    ['rf:td:x', 'renda_fixa', 20_000, 2_000], ['rf:rf:y', 'renda_fixa', null, 100],
    ['c:BTC', 'cripto', 5_000, null],
    ['m:Dólar à vista', 'dolar', 10_000, null], ['m:ZZZZ', 'exterior', 15_000, 600],
  ])
  expect(items.find(i => i.id === 'm:ZZZZ')).toMatchObject({ usd: true, gainPct: 0.25 })
  expect(items.find(i => i.id === 'rf:rf:y')).toMatchObject({ closed: true })
})

test('duplicados: manual de renda fixa com título aberto da B3, de cripto com Binance, de outro com banco', () => {
  const manual = [asset('cdb', 'renda_fixa'), asset('btc', 'cripto'), asset('ouro', 'outro'), asset('usd', 'dolar')]
  expect([...duplicates(p, manual, [])]).toEqual([['cdb', 'da B3 ou do banco'], ['btc', 'da Binance']])
  expect(duplicates(P({}), manual, [asset('x', 'outro'), asset('y', 'renda_fixa')]).get('ouro')).toBe('do banco')
  expect(duplicates(P({}), manual, [asset('y', 'renda_fixa')]).get('cdb')).toBe('do banco')
  expect(duplicates(P({}), manual, []).size).toBe(0)
})

test('composição: renda fixa por tipo e vencimento, resto por ativo com os menores somados', () => {
  const it = (name: string, valueCents: number | null, o: object = {}) => ({ kind: 'manual', id: name, name, valueCents, gainCents: null, gainPct: null, usd: false, closed: false, ...o }) as unknown as Item
  const rf = (name: string, v: number, maturity: string | null, o: object = {}) => it(name, v, { kind: 'rf', h: { maturity }, gainCents: v / 10, ...o })
  const [tipo, vence] = composicao('renda_fixa', [rf('CDB A', 100, '2027-12-25'), rf('CDB B', 200, '2027-12-26'), rf('Tesouro X', 600, '2040-01-01'), rf('Sem data', 100, null), rf('CDB velho', 999, '2020-01-01', { closed: true })], i => rfGroup(i.name), '2026-12-25')
  expect(tipo.fatias.map(f => [f.label, f.valueCents, f.pct])).toEqual([['Tesouro', 600, 0.6], ['CDB', 300, 0.3], ['Outros', 100, 0.1]])
  expect(tipo.fatias[0].gainPct).toBeCloseTo(60 / 540)
  expect(vence.fatias.map(f => [f.label, f.valueCents])).toEqual([['Até 1 ano', 100], ['De 1 a 3 anos', 200], ['Mais de 5 anos', 600], ['Sem vencimento informado', 100]])

  const nove = composicao('cripto', [...Array(9)].map((_, i) => it(`C${i}`, 10 + i)).concat(it('SEMCOT', null)), () => null, '2026-12-25')
  expect(nove).toHaveLength(1)
  expect(nove[0].fatias).toHaveLength(8)
  expect(nove[0].fatias.at(-1)).toMatchObject({ label: 'Outros 2', valueCents: 21, resto: true })
  expect(composicao('exterior', [it('VOO', 50), it('X', 50)], i => (i.name === 'VOO' ? 'Índice' : NO_SEGMENT), '2026-12-25').map(s => s.title)).toEqual(['Por segmento', 'Por ativo'])
  expect(composicao('cripto', [it('SEMCOT', null)], () => null, '2026-12-25')).toEqual([])
})

test('previdência aparece vazia no fim da lista, uma vez só, e não numa carteira sem nada', () => {
  expect(comPrevidencia([])).toEqual([])
  const list = comPrevidencia(carteiraClasses(p))
  expect(list.at(-1)).toMatchObject({ key: 'previdencia', label: 'Previdência', count: 0, valueCents: 0 })
  const com = carteiraClasses(P({ totalValueCents: 1_000, manual: [man('PREV', 'previdencia', 1_000, { costCents: 900 })] as never }))
  expect(comPrevidencia(com)).toEqual(com)
  expect(com[0]).toMatchObject({ key: 'previdencia', gainCents: 100, count: 1 })
})
