import { describe, expect, it } from 'vitest'
import type { Broker, Issuer, RfMove, RfPosition } from './records'
import type { TaxMonth } from './tax'
import type { CorporateEvent, DarfPayment, Dividend, Trade } from './types'
import { normalizeBroker } from './ledger'
import { comConhecidos } from './cnpjConhecidos'
import { BEM_CODES, bensDoAno, camposDoItem, camposDoRendimento, itemFeito, discriminacao, discriminacaoRf, emissorDoBem, lucroIsentoDoAno, pendencias, RF_CODES, rendaFixaDoAno, rendaVariavelDoAno, rendimentosDoAno, rendimentosRfDoAno } from './declaracao'

let seq = 0
const tr = (ticker: string, side: 'C' | 'V', qty: number, priceCents: number, tradeDate: string, o: Partial<Trade> = {}): Trade =>
  ({ id: `t${++seq}`, noteId: `n${seq}`, seq: 1, broker: 'ALFA', tradeDate, settleDate: tradeDate, side, assetType: 'Ação', ticker, qty, priceCents, feesCents: 0, irrfCents: 0, ...o })
const A = '11.222.333/0001-81'

describe('bensDoAno', () => {
  it('entra quem tinha posição em qualquer dos 31/12; vendido no ano fica zerado; ordem por custo', () => {
    const bens = bensDoAno([
      tr('AAAA3', 'C', 100, 1000, '2024-05-10'), tr('AAAA3', 'C', 100, 2000, '2025-03-10'),
      tr('BBBB11', 'C', 10, 10000, '2024-02-01', { assetType: 'FII' }), tr('BBBB11', 'V', 10, 11000, '2025-06-01', { assetType: 'FII' }),
      tr('CCCC3', 'C', 5, 1000, '2023-01-01'), tr('CCCC3', 'V', 5, 1000, '2023-06-01'),
    ], [], 2025)
    expect(bens.map(b => [b.ticker, b.qtyPrev, b.costPrevCents, b.qty, b.costCents])).toEqual([['AAAA3', 100, 100000, 200, 300000], ['BBBB11', 10, 100000, 0, 0]])
  })
  it('compra em 30/12 que liquida em janeiro fica para o ano seguinte (data de liquidação)', () => {
    const [b] = bensDoAno([tr('AAAA3', 'C', 10, 1000, '2024-01-10'), tr('AAAA3', 'C', 10, 1000, '2025-12-30', { settleDate: '2026-01-02' })], [], 2025)
    expect(b.qty).toBe(10)
  })
  it('mudança de ticker vira uma linha só, com o antigo no "era"', () => {
    const ev: CorporateEvent[] = [{ id: 'e1', kind: 'mudanca_ticker', ticker: 'VELH3', newTicker: 'NOVA3', date: '2025-04-01' }]
    const bens = bensDoAno([tr('VELH3', 'C', 50, 1000, '2024-03-01', { broker: 'BETA' })], ev, 2025)
    expect(bens.map(b => [b.ticker, b.oldTickers, b.qtyPrev, b.qty, b.costCents, b.brokers])).toEqual([['NOVA3', ['VELH3'], 50, 50, 50000, ['BETA']]])
  })
  it('desdobramento entra no saldo de cada corretora na proporção', () => {
    const ev: CorporateEvent[] = [{ id: 'e1', kind: 'desdobramento', ticker: 'AAAA3', date: '2025-03-01', qtyDelta: 900 }]
    const bens = bensDoAno([tr('AAAA3', 'C', 100, 1000, '2025-01-10', { broker: 'ALFA' }), tr('AAAA3', 'C', 10, 100, '2025-04-01', { broker: 'BETA' }), tr('AAAA3', 'V', 10, 100, '2025-04-02', { broker: 'BETA' }),
      tr('AAAA3', 'V', 500, 100, '2025-05-10', { broker: 'ALFA' })], ev, 2025)
    expect(bens.map(b => [b.qty, b.brokers])).toEqual([[500, ['ALFA']]])
  })
  it('conversão preserva as cotas do novo ticker que já estavam em outra corretora', () => {
    const ev: CorporateEvent[] = [{ id: 'e1', kind: 'mudanca_ticker', ticker: 'VELH3', newTicker: 'NOVA3', date: '2025-04-01', conversion: { qty: 50, costCents: 50000 } }]
    const [bem] = bensDoAno([
      tr('VELH3', 'C', 100, 1000, '2024-03-01', { broker: 'BETA' }),
      tr('NOVA3', 'C', 100, 1000, '2024-04-01'),
      tr('NOVA3', 'V', 50, 1200, '2025-05-01'),
    ], ev, 2025)
    expect(bem.qty).toBe(100)
    expect(bem.brokers).toEqual(expect.arrayContaining(['ALFA', 'BETA']))
  })
  it('corretoras pelo saldo de cada uma; sem saldo, as que negociaram', () => {
    const bens = bensDoAno([
      tr('AAAA3', 'C', 10, 1000, '2025-01-10', { broker: 'ALFA' }), tr('AAAA3', 'C', 10, 1000, '2025-01-11', { broker: 'BETA' }), tr('AAAA3', 'V', 10, 1000, '2025-02-11', { broker: 'BETA' }),
      tr('BBBB3', 'C', 10, 1000, '2024-01-10', { broker: 'GAMA' }), tr('BBBB3', 'V', 10, 1000, '2025-02-11', { broker: 'GAMA' }),
    ], [], 2025)
    expect(bens.map(b => [b.ticker, b.brokers])).toEqual([['AAAA3', ['ALFA']], ['BBBB3', ['GAMA']]])
  })
})

describe('emissorDoBem', () => {
  it('sem cadastro usa a lista conhecida; TRXF11 sai "conferir", WEGE3 sai com o CNPJ e "ok"; o cadastro da pessoa manda', () => {
    const vazio = new Map<string, Issuer>()
    expect(emissorDoBem('TRXF11', vazio).status).toBe('conferir')
    expect(emissorDoBem('WEGE3', vazio)).toMatchObject({ issuer: { cnpj: '84.429.695/0001-11' }, status: 'ok' })
    const meu = new Map<string, Issuer>([['TRXF11', { ticker: 'TRXF11', name: 'TRX', cnpj: A }]])
    expect(emissorDoBem('TRXF11', meu)).toMatchObject({ issuer: { cnpj: A }, status: 'ok' })
    expect(emissorDoBem('ZZZZ3', vazio)).toEqual({ issuer: undefined, status: 'conferir' })
    // mudança de ticker: o cadastro da pessoa pelo ticker antigo ganha da lista conhecida
    const antigo = new Map<string, Issuer>([['TRXF12', { ticker: 'TRXF12', name: 'TRX', cnpj: A }]])
    expect(emissorDoBem('TRXF11', antigo, ['TRXF12'])).toMatchObject({ issuer: { cnpj: A }, status: 'ok' })
  })
  it('CNPJ a conferir não preenche sozinho: TRXF11 sem cadastro segue pendente, WEGE3 não', () => {
    const bens = bensDoAno([tr('WEGE3', 'C', 10, 3800, '2025-02-01'), tr('TRXF11', 'C', 10, 10000, '2025-02-01', { assetType: 'FII' })], [], 2025)
    expect(pendencias(bens, [], comConhecidos(new Map()), new Map([['ALFA', { code: 'ALFA', name: 'Alfa', cnpj: A }]])).tickers).toEqual(['TRXF11'])
  })
})

describe('discriminacao', () => {
  const issuer: Issuer = { ticker: 'AAAA3', name: 'EMPRESA EXEMPLO S.A.', cnpj: A }
  const brokers = new Map<string, Broker>([['ALFA', { code: 'ALFA', name: 'CORRETORA ALFA S.A.', cnpj: A }]])
  const bem = { ticker: 'AAAA3', oldTickers: [], assetType: 'Ação' as const, qtyPrev: 100, costPrevCents: 100000, qty: 200, costCents: 300000, brokers: ['ALFA'] }
  it('ação com uma corretora', () => {
    expect(discriminacao(bem, 2025, issuer, brokers)).toBe(`200 Ações de EMPRESA EXEMPLO S.A. ao custo de R$ 15,0000 cada - Ticker: AAAA3 - Custodiadas na corretora: CORRETORA ALFA S.A. - CNPJ: ${A}`)
  })
  it('cotas em duas corretoras, uma sem cadastro', () => {
    expect(discriminacao({ ...bem, assetType: 'FII', ticker: 'BBBB11', qty: 3, costCents: 30000, brokers: ['ALFA', 'BETA'] }, 2025, undefined, brokers))
      .toBe(`3 Cotas de [razão social não cadastrada] ao custo de R$ 100,0000 cada - Ticker: BBBB11 - Custodiadas nas corretoras: CORRETORA ALFA S.A. - CNPJ: ${A} e BETA - CNPJ: [CNPJ não cadastrado]`)
  })
  it('zerada no ano', () => {
    expect(discriminacao({ ...bem, qty: 0, costCents: 0 }, 2025, issuer, brokers)).toBe('Posição zerada em 31/12/2025. Em 31/12/2024: 100 Ações de EMPRESA EXEMPLO S.A. - Ticker: AAAA3')
  })
  it('códigos da Receita por classe', () => {
    expect([BEM_CODES['Ação'].grupo, BEM_CODES['Ação'].codigo, BEM_CODES.FII.codigo, BEM_CODES.ETF.codigo, BEM_CODES['ETF RF'].codigo, BEM_CODES.BDR.grupo]).toEqual(['03', '01', '03', '06', '08', '04'])
  })
})

describe('rendimentos e renda variável', () => {
  const dv = (ticker: string, kind: Dividend['kind'], payDate: string, amountCents: number): Dividend => ({ id: `${ticker}${payDate}${kind}`, ticker, kind, payDate, amountCents, broker: null, source: 'b3', sourceKey: null })
  it('agrupa por CNPJ da pagadora e mapeia 09/26/10; sem CNPJ agrupa pelo ticker', () => {
    const issuers = new Map<string, Issuer>([['AAAA3', { ticker: 'AAAA3', name: 'EMPRESA EXEMPLO', cnpj: A }], ['AAAA4', { ticker: 'AAAA4', name: 'EMPRESA EXEMPLO', cnpj: A }]])
    const r = rendimentosDoAno([dv('AAAA3', 'Dividendo', '2025-03-01', 1000), dv('AAAA4', 'Dividendo', '2025-04-01', 500), dv('AAAA3', 'JCP', '2025-05-01', 300),
      dv('BBBB11', 'Rendimento', '2025-06-01', 700), dv('AAAA3', 'Dividendo', '2024-12-31', 9999)], 2025, issuers, () => 'Ação')
    expect(r).toEqual([
      { linha: '09', payerKey: A, name: 'EMPRESA EXEMPLO', cnpj: A, tickers: ['AAAA3', 'AAAA4'], cents: 1500 },
      { linha: '99', payerKey: 'BBBB11', name: null, cnpj: null, tickers: ['BBBB11'], cents: 700 },
      { linha: '10', payerKey: A, name: 'EMPRESA EXEMPLO', cnpj: A, tickers: ['AAAA3'], cents: 300 },
    ])
  })
  const pot = (o: Partial<TaxMonth['comum']> = {}): TaxMonth['comum'] => ({ resultCents: 0, exemptProfitCents: 0, lossInCents: 0, baseCents: 0, taxDueCents: 0, irrfMonthCents: 0, irrfUsedCents: 0, irrfCarryOutCents: 0, lossOutCents: 0, taxPayableCents: 0, ...o })
  const tm = (month: string, stockSalesCents: number, comum: Partial<TaxMonth['comum']>, fii: Partial<TaxMonth['comum']> = {}): TaxMonth => ({ month, stockSalesCents, comum: pot(comum), fii: pot(fii), incomplete: false })
  const tax = [tm('2025-01', 0, {}), tm('2025-03', 500000, { resultCents: 182000, taxPayableCents: 27209, irrfMonthCents: 91 }), tm('2025-06', 100000, { resultCents: -64000, exemptProfitCents: 3000 }), tm('2025-07', 0, {}, { resultCents: 5000, taxPayableCents: 1000 }), tm('2024-12', 100, { exemptProfitCents: 999 })]
  it('dividendo de BDR é renda do exterior: sai dos isentos e vai num grupo tributável próprio', () => {
    const r = rendimentosDoAno([dv('FFFF39', 'Dividendo', '2025-03-01', 800), dv('AAAA3', 'Dividendo', '2025-03-01', 1000)], 2025, new Map(), t => (t === 'FFFF39' ? 'BDR' : 'Ação'))
    expect(r.map(x => [x.linha, x.payerKey, x.cents])).toEqual([['09', 'AAAA3', 1000], ['bdr', 'FFFF39', 800]])
  })
  it('lucro isento soma só o ano', () => expect(lucroIsentoDoAno(tax, 2025)).toBe(3000))
  it('só meses com operação; DARF pago pelo mês de competência', () => {
    const pay: DarfPayment[] = [{ month: '2025-03', paidAt: '2025-04-30', principalCents: 27209, totalPaidCents: 27209 }, { month: '2025-07', paidAt: '2026-01-10', principalCents: 1000, totalPaidCents: 1100 }]
    const r = rendaVariavelDoAno(tax, pay, 2025)
    expect(r.comum.map(l => [l.month, l.resultCents, l.taxPayableCents, l.darfPaidCents])).toEqual([['2025-03', 182000, 27209, 27209], ['2025-06', -64000, 0, 0]])
    expect(r.fii.map(l => [l.month, l.resultCents, l.darfPaidCents])).toEqual([['2025-07', 5000, 1000]])
  })
  it('pendências: tickers sem cadastro (bens e rendimentos) e corretoras sem cadastro', () => {
    const bens = bensDoAno([tr('AAAA3', 'C', 1, 100, '2025-01-01', { broker: 'ALFA' })], [], 2025)
    const rend = rendimentosDoAno([dv('BBBB11', 'Rendimento', '2025-06-01', 700)], 2025, new Map(), () => 'FII')
    expect(pendencias(bens, rend, new Map(), new Map())).toEqual({ tickers: ['AAAA3', 'BBBB11'], brokers: ['ALFA'] })
  })
})

describe('renda fixa da B3', () => {
  let k = 0
  const INST = 'CORRETORA TESTE S/A'
  const TD = 'Tesouro IPCA+ 2035', CDB = 'CDB - CDB0000AA00 - BANCO LARANJA S/A', LCI = 'LCI - LCI0000BB00 - BANCO LARANJA S/A'
  const mv = (product: string, kind: RfMove['kind'], date: string, qty: number, valueCents: number | null): RfMove =>
    ({ id: String(++k), key: product.startsWith('Tesouro') ? `td:${product.toLowerCase()}` : `rf:${product.split(' - ')[1]}`, product, date, kind, qty, valueCents, sourceKey: `b3rf:${date}:Mov:${product}:${INST}:${qty}:${valueCents}` })
  const moves = [
    mv(TD, 'aplicacao', '2024-03-01', 2, 600000), mv(TD, 'aplicacao', '2025-02-01', 1, 320000), mv(TD, 'saida', '2025-08-01', 1, 330000), mv(TD, 'juros', '2025-07-15', 3, 9000),
    mv(CDB, 'aplicacao', '2025-04-01', 1, 100000), mv(CDB, 'juros', '2025-10-01', 1, 4000),
    mv(LCI, 'aplicacao', '2024-06-01', 1, 50000), mv(LCI, 'saida', '2025-06-01', 1, 55000), mv(LCI, 'juros', '2025-06-01', 1, 5000),
    mv(CDB, 'aplicacao', '2026-01-10', 1, 100000),
  ]
  it('aplicado em aberto em cada 31/12 por título, com grupo/código pelo tipo', () => {
    const r = rendaFixaDoAno(moves, [], 2025)
    expect(r.map(b => [b.name, b.tipo, b.appliedPrevCents, b.appliedCents, b.qty])).toEqual([
      ['Tesouro IPCA+ 2035', 'tributavel', 600000, 613333, 2],
      ['CDB BANCO LARANJA S/A', 'tributavel', 0, 100000, 1],
      ['LCI BANCO LARANJA S/A', 'isento', 50000, 0, 0],
    ])
    expect(r[0].institutions).toEqual([INST])
    expect([RF_CODES.tributavel.grupo, RF_CODES.tributavel.codigo, RF_CODES.isento.codigo]).toEqual(['04', '02', '03'])
  })
  it('LCD e CDCA são isentos', () => {
    const r = rendaFixaDoAno([mv('LCD - LCD0000CC00 - BANCO LARANJA S/A', 'aplicacao', '2025-01-10', 1, 1000), mv('CDCA - CDCA000DD00 - AGRO TESTE S/A', 'aplicacao', '2025-01-10', 1, 1000)], [], 2025)
    expect(r.map(b => b.tipo)).toEqual(['isento', 'isento'])
  })
  it('saída sem a compra no período marca o título como parcial', () => {
    const [b] = rendaFixaDoAno([mv(CDB, 'saida', '2025-03-01', 1, 1000)], [], 2025)
    expect(b.partial).toBe(true)
  })
  it('nome e emissor da Posição quando houver', () => {
    const p: RfPosition = { key: 'rf:CDB0000AA00', family: 'rf', product: 'CDB - BANCO LARANJA S/A', issuer: 'BANCO LARANJA S/A', indexer: 'CDI', maturity: null, qty: 1, appliedCents: null, valueCents: 1, asOf: '2026-10-01' }
    expect(rendaFixaDoAno(moves, [p], 2025).find(b => b.key === p.key)?.name).toBe('CDB BANCO LARANJA S/A')
  })
  it('discriminação com a custódia na B3 e o CNPJ da corretora cadastrada', () => {
    const [td, , lci] = rendaFixaDoAno(moves, [], 2025)
    const brokers = new Map([[normalizeBroker(INST), { code: normalizeBroker(INST), name: 'CORRETORA TESTE S/A', cnpj: A }]])
    expect(discriminacaoRf(td, 2025, brokers)).toBe(`Tesouro IPCA+ 2035 - Quantidade: 2 - custodiado na B3 via CORRETORA TESTE S/A - CNPJ: ${A}, valor aplicado`)
    expect(discriminacaoRf(lci, 2025, new Map())).toBe('Resgatado ou vendido em 2025. Em 31/12/2024: LCI BANCO LARANJA S/A - Quantidade: 1 - custodiado na B3 via CORRETORA TESTE S/A - CNPJ: [CNPJ não cadastrado], valor aplicado')
  })
  it('juros do ano por fonte: tributáveis na 06 da exclusiva, LCI/LCA na 12 dos isentos', () => {
    expect(rendimentosRfDoAno(moves, [], 2025).map(r => [r.linha, r.name, r.cnpj, r.cents])).toEqual([
      ['06', 'Tesouro Direto', null, 9000], ['06', 'BANCO LARANJA S/A', null, 4000], ['12', 'BANCO LARANJA S/A', null, 5000],
    ])
  })
})

describe('camposDoItem', () => {
  const fii = { ticker: 'HGLG11', oldTickers: [], assetType: 'FII' as const, qtyPrev: 150, costPrevCents: 2313000, qty: 175, costCents: 123456, brokers: [] }
  it('FII na ordem do programa: grupo, código, CNPJ, discriminação e as duas situações, já formatados', () => {
    const c = camposDoItem(fii, 2025, { issuer: { ticker: 'HGLG11', name: 'Pátria Log FII', cnpj: '11728688000147' }, status: 'ok' }, new Map())
    expect(c.map(x => x.campo)).toEqual(['Grupo', 'Código', 'CNPJ', 'Discriminação', 'Situação em 31/12/2024', 'Situação em 31/12/2025'])
    expect(c.map(x => x.valor)).toEqual(['07 – Fundos', '03 – Fundos de Investimento Imobiliário (FII)', '11.728.688/0001-47',
      '175 Cotas de Pátria Log FII ao custo de R$ 7,0546 cada - Ticker: HGLG11', '23.130,00', '1.234,56'])
    expect(c[2].ondeColar).toBe('Bens e Direitos › Novo › CNPJ')
    expect(c.some(x => x.conferir)).toBe(false)
  })
  it('CNPJ a conferir aparece com o aviso e não entra na discriminação', () => {
    const c = camposDoItem(fii, 2025, { issuer: { ticker: 'HGLG11', name: 'X', cnpj: A }, status: 'conferir' }, new Map())
    expect(c[2]).toMatchObject({ valor: A, conferir: true })
    expect(c[3].valor).toContain('[razão social não cadastrada]')
    expect(c[3].conferir).toBe(true)
  })
  it('ETF: código 07-06 não confirmado vem com "conferir"; FII não', () => {
    const emissor = { issuer: { ticker: 'BOVA11', name: 'X', cnpj: A }, status: 'ok' as const }
    expect(camposDoItem({ ...fii, assetType: 'ETF' }, 2025, emissor, new Map())[1]).toMatchObject({ campo: 'Código', valor: expect.stringContaining('06'), conferir: true })
    expect(camposDoItem(fii, 2025, emissor, new Map())[1].conferir).toBeUndefined()
  })
  it('rendimento sem CNPJ confirmado mostra o sugerido com "conferir"', () => {
    const r = { linha: '99' as const, payerKey: 'TRXF11', name: null, cnpj: null, tickers: ['TRXF11'], cents: 123456 }
    const c = camposDoRendimento(r, { ticker: 'TRXF11', name: 'TRX', cnpj: A })
    expect(c.map(x => [x.campo, x.valor])).toEqual([['Tipo de rendimento', '99 – Outros (rendimentos de FII)'], ['CNPJ da fonte pagadora', A], ['Nome da fonte pagadora', 'TRX'], ['Valor', '1.234,56']])
    expect(c[1].conferir).toBe(true)
    expect(c[2].conferir).toBe(true) // nome veio da lista, como o CNPJ
    const ok = camposDoRendimento({ ...r, name: 'TRX', cnpj: A })
    expect(ok.map(x => x.valor).slice(1, 3)).toEqual([A, 'TRX'])
    expect(ok.some(x => x.conferir)).toBe(false)
    const rf = camposDoRendimento({ ...r, name: 'Tesouro Direto', cnpj: null })
    expect(rf[2].conferir).toBeUndefined() // nome do próprio relatório, sem CNPJ: não é "não confirmado"
  })
  it('item só fica pronto com todo campo copiado; campo vazio (sem CNPJ) nunca conta como feito', () => {
    const campos = [{ campo: 'Grupo', valor: '07', ondeColar: '' }, { campo: 'CNPJ', valor: '', ondeColar: '' }]
    expect(itemFeito('b|X', campos, new Set(['b|X|Grupo']))).toBe(false)
    expect(itemFeito('b|X', campos.slice(0, 1), new Set(['b|X|Grupo']))).toBe(true)
    expect(itemFeito('b|X', campos.slice(0, 1), new Set(['b|Y|Grupo']))).toBe(false)
    expect(itemFeito('b|X', [{ ...campos[0], conferir: true }], new Set(['b|X|Grupo']))).toBe(false)
  })
})
