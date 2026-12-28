import { beforeEach, describe, expect, test } from 'vitest'
import { createLegacySqliteDb, createRawDb, createTestDb, tmpPath, type Db } from './testDb'
import { replay } from '../domain/ledger'
import {
  deleteEvent, deleteManualAsset, deleteNote, deletePayment, deleteQuote, getAlias, loadAll, renormalizeBrokers, replaceNote,
  saveAlias, saveEvent, saveManualAsset, saveNote, saveOpeningLoss, savePayment, setBonificacaoCost, upsertDividends, upsertQuote,
  saveMetasClasse, savePerguntas, saveRespostas, saveProjecaoConfig,
} from './repo'
import { PERGUNTAS_PADRAO } from '../domain/diagrama'

let db: Db
beforeEach(async () => { db = await createTestDb() })

const nota = { number: '123', broker: 'CLEAR', tradeDate: '2024-01-05', settleDate: '2024-01-09', source: 'pdf' as const, sourceKey: null, label: null }
const trades = [
  { seq: 1, side: 'C' as const, assetType: 'Ação' as const, ticker: 'itsa4', qty: 100, priceCents: 1000, feesCents: 5, irrfCents: 0 },
  { seq: 2, side: 'C' as const, assetType: 'FII' as const, ticker: 'HGLG11F', qty: 10, priceCents: 15000, feesCents: 3, irrfCents: 0 },
]

describe('notas', () => {
  test('salva nota com trades e recarrega', async () => {
    const r = await saveNote(db, nota, trades)
    expect(r).toHaveProperty('id')
    const d = await loadAll(db)
    expect(d.notes).toHaveLength(1)
    expect(d.notes[0]).toMatchObject({ number: '123', broker: 'CLEAR', tradeDate: '2024-01-05' })
    expect(d.trades).toHaveLength(2)
    expect(d.trades[0]).toMatchObject({ noteId: (r as { id: string }).id, broker: 'CLEAR', tradeDate: '2024-01-05', settleDate: '2024-01-09', seq: 1, side: 'C', qty: 100, priceCents: 1000, feesCents: 5, irrfCents: 0 })
    expect(d.trades.map(t => t.ticker)).toEqual(['ITSA4', 'HGLG11']) // normalizeTicker
  })
  test('excluir nota apaga os trades', async () => {
    const r = (await saveNote(db, nota, trades)) as { id: string }
    await deleteNote(db, r.id)
    const d = await loadAll(db)
    expect(d.notes).toHaveLength(0)
    expect(d.trades).toHaveLength(0)
  })
  test('nota com o mesmo sourceKey é ignorada', async () => {
    expect(await saveNote(db, { ...nota, sourceKey: 'pdf:CLEAR:123' }, trades)).toHaveProperty('id')
    expect(await saveNote(db, { ...nota, sourceKey: 'pdf:CLEAR:123' }, trades)).toEqual({ skipped: 'duplicada' })
  })
  test('a mesma nota vinda da planilha e depois do PDF é duplicada', async () => {
    await saveNote(db, { number: '123', broker: 'CLEAR CORRETORA - GRUPO XP', tradeDate: '2024-01-05', settleDate: '2024-01-09', source: 'planilha', sourceKey: 'planilha:x', label: null }, trades)
    expect(await saveNote(db, { number: '123', broker: 'CLEAR', tradeDate: '2024-01-05', settleDate: '2024-01-09', source: 'pdf', sourceKey: 'pdf:CLEAR:123', label: null }, trades)).toEqual({ skipped: 'duplicada' })
  })
  test('editar nota troca os trades e mantém a nota única', async () => {
    const r = (await saveNote(db, nota, trades)) as { id: string }
    const n = await replaceNote(db, r.id, { ...nota, number: '124' }, [trades[0]])
    const d = await loadAll(db)
    expect(d.notes).toHaveLength(1)
    expect(d.notes[0]).toMatchObject({ id: n.id, number: '124' })
    expect(d.trades).toHaveLength(1)
  })
  test('editar para uma nota que já existe regrava a original', async () => {
    const a = (await saveNote(db, nota, trades)) as { id: string }
    await saveNote(db, { ...nota, number: '999' }, trades)
    await expect(replaceNote(db, a.id, { ...nota, number: '999' }, [trades[0]])).rejects.toThrow()
    const d = await loadAll(db)
    expect(d.notes.map(n => n.number).sort()).toEqual(['123', '999'])
    expect(d.trades).toHaveLength(4)
  })
  test('editar nota é um comando só: falha no meio deixa a original e a operação da B3 como estavam', async () => {
    await saveNote(db, { number: 'B3 2024-01-05', broker: 'CLEAR', tradeDate: '2024-01-05', settleDate: '2024-01-09', source: 'sem_nota', sourceKey: 'b3neg:2024-01-05:CLEAR', label: null }, [trades[0]])
    const a = (await saveNote(db, nota, [trades[1]])) as { id: string }
    const before = await loadAll(db)
    await expect(replaceNote(db, a.id, { ...nota, number: '124' }, [trades[0], { ...trades[1], side: 'X' as never }])).rejects.toThrow()
    expect(await loadAll(db)).toEqual(before)
    let n = 0
    await replaceNote({ ...db, execute: (sql, p) => { n++; return db.execute(sql, p) } }, a.id, { ...nota, number: '124' }, trades)
    const d = await loadAll(db)
    expect([n, d.notes.map(x => x.number), d.trades.length]).toEqual([1, ['124'], 2]) // a da B3 deu lugar à da nota
  })
  test('editar nota mantendo número e chave não acusa duplicada', async () => {
    const a = (await saveNote(db, { ...nota, sourceKey: 'pdf:CLEAR:123' }, trades)) as { id: string }
    await replaceNote(db, a.id, { ...nota, sourceKey: 'pdf:CLEAR:123' }, [trades[1]])
    expect((await loadAll(db)).trades.map(t => t.ticker)).toEqual(['HGLG11'])
    await expect(replaceNote(db, 'nao-existe', nota, trades)).rejects.toThrow('Nota não encontrada')
  })
  test('nota com o mesmo total dividido de outro jeito substitui a da B3, só na corretora dela', async () => {
    const t = (qty: number, seq = 1) => ({ seq, side: 'C' as const, assetType: 'Ação' as const, ticker: 'AAAA3', qty, priceCents: 1000, feesCents: 0, irrfCents: 0 })
    const auto = (broker: string, date: string, list: ReturnType<typeof t>[]) => saveNote(db, { number: `B3 ${date}`, broker, tradeDate: date, settleDate: date, source: 'sem_nota', sourceKey: `b3neg:${date}:${broker}`, label: null }, list)
    await auto('CLEAR', '2024-01-05', [t(200)]); await auto('XP', '2024-01-05', [t(200)])
    await saveNote(db, { ...nota, broker: 'XP', number: '90' }, [t(100), t(100, 2)])
    await auto('XP', '2024-02-05', [t(100), t(100, 2)])
    await saveNote(db, { ...nota, broker: 'XP', number: '91', tradeDate: '2024-02-05' }, [t(200)])
    const d = await loadAll(db)
    expect(d.notes.map(n => `${n.broker} ${n.number}`).sort()).toEqual(['CLEAR B3 2024-01-05', 'XP 90', 'XP 91'])
    expect(d.trades.reduce((s, x) => s + x.qty, 0)).toBe(600)
  })
  test('nota em PDF ou à mão substitui a mesma operação da B3 ou da Pluggy; nota que fica vazia some', async () => {
    const t = (ticker: string, qty: number, side: 'C' | 'V' = 'C') => ({ seq: 1, side, assetType: 'Ação' as const, ticker, qty, priceCents: 1000, feesCents: 0, irrfCents: 0 })
    const auto = (key: string, list: ReturnType<typeof t>[]) => saveNote(db, { number: key, broker: 'CORRETORA AZUL', tradeDate: '2024-01-05', settleDate: '2024-01-09', source: 'sem_nota', sourceKey: `${key}:2024-01-05:CORRETORA AZUL`, label: null }, list.map((x, i) => ({ ...x, seq: i + 1 })))
    await auto('b3neg', [t('AAAA3', 100), t('BBBB4', 5)])
    await auto('pluggy', [t('FIIA11', 10)])
    await saveNote(db, { number: 'leilao', broker: 'CORRETORA AZUL', tradeDate: '2024-01-05', settleDate: '2024-01-05', source: 'sem_nota', sourceKey: 'b3leilao:2024-01-05:AAAA3:100', label: null }, [t('AAAA3', 100)])
    await saveNote(db, { ...nota, broker: 'CORRETORA AZUL', number: '77' }, [t('aaaa3', 100), { ...t('FIIA11', 10), seq: 2 }, { ...t('BBBB4', 6), seq: 3 }])
    const d = await loadAll(db)
    expect(d.notes.map(n => n.number).sort()).toEqual(['77', 'b3neg', 'leilao']) // a da Pluggy ficou vazia
    expect(d.trades.filter(x => x.noteId === d.notes.find(n => n.number === 'b3neg')!.id).map(x => x.ticker)).toEqual(['BBBB4']) // qty diferente fica
    expect(d.trades.filter(x => x.ticker === 'AAAA3')).toHaveLength(2) // a do leilão não é da Negociação
    // venda e outro dia não casam; sem_nota digitada não substitui nada
    await auto('pluggy', [t('CCCC3', 1)])
    await saveNote(db, { ...nota, number: '78', tradeDate: '2024-01-06' }, [t('CCCC3', 1)])
    await saveNote(db, { ...nota, number: '79' }, [t('CCCC3', 1, 'V')])
    await saveNote(db, { ...nota, number: '', source: 'sem_nota', sourceKey: null }, [t('CCCC3', 1)])
    expect((await loadAll(db)).trades.filter(x => x.ticker === 'CCCC3')).toHaveLength(4)
  })
  test('quantidade fracionária (leilão de fração, bonificação) volta igual', async () => {
    await saveNote(db, nota, [{ ...trades[0], side: 'V', qty: 0.9 }])
    await saveEvent(db, { kind: 'bonificacao', ticker: 'ITSA4', date: '2024-02-01', qtyDelta: 0.9, unitCostCents: null })
    const d = await loadAll(db)
    expect([d.trades[0].qty, d.events[0]]).toMatchObject([0.9, { qtyDelta: 0.9 }])
  })
  test('falha ao inserir trades apaga a nota', async () => {
    await expect(saveNote(db, nota, [{ ...trades[0], side: 'X' as never }])).rejects.toThrow()
    expect((await loadAll(db)).notes).toHaveLength(0)
  })
})

describe('renormalizeBrokers', () => {
  test('chaves gravadas por extenso passam à chave curta; o cadastro do IR já existente com a curta fica', async () => {
    const raw = 'XP INVESTIMENTOS CCTVM S/A'
    await db.execute("INSERT INTO notes (id, number, broker, trade_date, settle_date, source, source_key) VALUES ('n1', 'B3 2024-01-05', ?, '2024-01-05', '2024-01-09', 'sem_nota', ?)", [raw, `b3neg:2024-01-05:${raw}`])
    await db.execute("INSERT INTO notes (id, number, broker, trade_date, settle_date, source) VALUES ('n2', '1', 'CLEAR', '2024-01-05', '2024-01-09', 'manual')")
    await db.execute("INSERT INTO dividends (id, ticker, kind, pay_date, amount_cents, broker, source) VALUES ('d1', 'AAAA3', 'Dividendo', '2024-02-01', 100, ?, 'b3')", [raw])
    await db.execute("INSERT INTO brokers (code, name, cnpj) VALUES (?, 'XP INVESTIMENTOS CCTVM S/A', '11.222.333/0001-81'), ('NU INVEST CORRETORA DE VALORES S.A.', 'Nu', ''), ('NU', 'Nu Invest', '11.444.777/0001-61')", [raw])
    await renormalizeBrokers(db)
    await renormalizeBrokers(db) // idempotente
    const d = await loadAll(db)
    expect(d.notes.map(n => [n.broker, n.sourceKey])).toEqual([['CLEAR', null], ['XP', 'b3neg:2024-01-05:XP']])
    expect(d.dividends[0].broker).toBe('XP')
    expect(await db.select('SELECT code, cnpj FROM brokers ORDER BY code')).toEqual([
      { code: 'NU', cnpj: '11.444.777/0001-61' }, { code: 'NU INVEST CORRETORA DE VALORES S.A.', cnpj: '' }, { code: 'XP', cnpj: '11.222.333/0001-81' },
    ])
  })
})

describe('renormalizeBrokers com a nota curta já gravada', () => {
  const raw = 'XP INVESTIMENTOS CCTVM S/A'
  const note = (id: string, broker: string, number = '7') => db.execute("INSERT INTO notes (id, number, broker, trade_date, settle_date, source) VALUES (?, ?, ?, '2024-01-05', '2024-01-09', 'pdf')", [id, number, broker])
  const trade = (id: string, noteId: string, qty = 100) => db.execute("INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES (?, ?, 1, 'C', 'Ação', 'AAAA3', ?, 1000, 0, 0)", [id, noteId, qty])

  test('mesmas operações: a nota por extenso some e nada conta duas vezes', async () => {
    await note('curta', 'XP'); await trade('t1', 'curta')
    await note('longa', raw); await trade('t2', 'longa')
    expect(await renormalizeBrokers(db)).toEqual({ conflicts: 0 })
    const d = await loadAll(db)
    expect(d.notes.map(n => [n.id, n.broker])).toEqual([['curta', 'XP']])
    expect(d.trades.map(t => t.id)).toEqual(['t1'])
  })

  test('operações diferentes: mantém as duas e devolve o conflito', async () => {
    await note('curta', 'XP'); await trade('t1', 'curta')
    await note('longa', raw); await trade('t2', 'longa', 200)
    expect(await renormalizeBrokers(db)).toEqual({ conflicts: 1 })
    expect((await loadAll(db)).notes.map(n => n.id).sort()).toEqual(['curta', 'longa'])
  })

  test('roda uma vez por versão da normalização', async () => {
    await renormalizeBrokers(db)
    await note('longa', raw)
    await renormalizeBrokers(db)
    expect((await loadAll(db)).notes[0].broker).toBe(raw)
    await db.execute("UPDATE meta SET value = '0' WHERE key = 'reparo.corretoras'") // versão antiga
    await renormalizeBrokers(db)
    expect((await loadAll(db)).notes[0].broker).toBe('XP')
  })
})

describe('proventos', () => {
  test('provento repetido é ignorado e o da B3 substitui o da planilha no mesmo mês', async () => {
    await upsertDividends(db, [{ ticker: 'HGLG11', kind: 'Rendimento', payDate: '2024-03-01', amountCents: 1000, broker: null, source: 'planilha', sourceKey: 'planilha:HGLG11:2024-03:Rendimento' }])
    const r = await upsertDividends(db, [
      { ticker: 'HGLG11', kind: 'Rendimento', payDate: '2024-03-14', amountCents: 1100, broker: 'CLEAR', source: 'b3', sourceKey: 'b3:x' },
      { ticker: 'HGLG11', kind: 'Rendimento', payDate: '2024-03-14', amountCents: 1100, broker: 'CLEAR', source: 'b3', sourceKey: 'b3:x' },
    ])
    expect(r).toEqual({ inserted: 1, skipped: 1, replaced: 1 })
    expect((await loadAll(db)).dividends.map(d => d.amountCents)).toEqual([1100])
    expect(await upsertDividends(db, [{ ticker: 'HGLG11', kind: 'Rendimento', payDate: '2024-03-01', amountCents: 1000, broker: null, source: 'planilha', sourceKey: 'planilha:HGLG11:2024-03:Rendimento' }])).toEqual({ inserted: 0, skipped: 1, replaced: 0 })
  })
})

test('proventos numa lista só: o mesmo dos dois relatórios da B3 entra uma vez e o da planilha cede ao da B3', async () => {
  const d = (over = {}) => ({ ticker: 'HGLG11', kind: 'Rendimento' as const, payDate: '2024-03-14', amountCents: 1100, broker: 'CLEAR', source: 'b3' as const, sourceKey: 'b3:x', ...over })
  let n = 0
  const contador: Db = { ...db, execute: (sql, p) => { n++; return db.execute(sql, p) } }
  expect(await upsertDividends(contador, [
    d({ source: 'planilha', sourceKey: 'planilha:1', payDate: '2024-03-01', broker: null }), d(), d({ sourceKey: 'b3prov:x' }), d({ sourceKey: 'b3:y' }), d({ ticker: 'KNRI11', sourceKey: 'b3:z' }),
  ])).toEqual({ inserted: 4, skipped: 1, replaced: 1 })
  expect((await loadAll(db)).dividends.map(x => x.sourceKey).sort()).toEqual(['b3:x', 'b3:y', 'b3:z'])
  expect(n).toBe(1)
})

describe('eventos, pagamentos, cotações, manuais, aliases', () => {
  test('conversão registra as cotas recebidas e seu custo, e a venda integral zera a posição', async () => {
    const conversion = { qty: 88, costCents: 733873 }
    await saveNote(db, nota, [{ ...trades[1], ticker: 'AAAA11', qty: 99 }])
    await saveEvent(db, { kind: 'mudanca_ticker', ticker: 'AAAA11', newTicker: 'BBBB11', date: '2024-02-01', conversion })
    const beforeSale = await loadAll(db)
    expect(beforeSale.events[0]).toMatchObject({ conversion })
    expect(replay(beforeSale.trades, beforeSale.events).positions).toEqual([{ ticker: 'BBBB11', assetType: 'FII', qty: 88, totalCostCents: 733873 }])

    await saveNote(db, { ...nota, number: '456', tradeDate: '2024-03-01', settleDate: '2024-03-05' }, [
      { ...trades[1], ticker: 'BBBB11', side: 'V', qty: 50 },
      { ...trades[1], seq: 3, ticker: 'BBBB11', side: 'V', qty: 38 },
    ])
    const afterSale = await loadAll(db)
    const result = replay(afterSale.trades, afterSale.events)
    expect(result.positions).toEqual([])
    expect(result.warnings).toEqual([])
    expect(result.sales.reduce((total, sale) => total + sale.costBasisCents, 0)).toBe(733873)
  })

  test('eventos: grava, ignora sourceKey repetido, ajusta custo da bonificação e apaga', async () => {
    const r = (await saveEvent(db, { kind: 'bonificacao', ticker: 'itsa4', date: '2024-02-01', qtyDelta: 10, unitCostCents: null, sourceKey: 'k' })) as { id: string }
    expect(await saveEvent(db, { kind: 'bonificacao', ticker: 'ITSA4', date: '2024-02-01', qtyDelta: 10, unitCostCents: null, sourceKey: 'k' })).toEqual({ skipped: 'duplicada' })
    await saveEvent(db, { kind: 'mudanca_ticker', ticker: 'AAAA3', newTicker: 'bbbb3', date: '2024-03-01' })
    await setBonificacaoCost(db, r.id, 250)
    let ev = (await loadAll(db)).events
    expect(ev).toHaveLength(2)
    expect(ev.find(e => e.id === r.id)).toEqual({ id: r.id, kind: 'bonificacao', ticker: 'ITSA4', date: '2024-02-01', qtyDelta: 10, unitCostCents: 250 })
    expect(ev.find(e => e.kind === 'mudanca_ticker')).toMatchObject({ ticker: 'AAAA3', newTicker: 'BBBB3' })
    await deleteEvent(db, r.id)
    ev = (await loadAll(db)).events
    expect(ev).toHaveLength(1)
  })
  test('pagamentos de DARF: regrava o mês e apaga', async () => {
    await savePayment(db, { month: '2024-03', paidAt: '2024-04-30', principalCents: 100, totalPaidCents: 110 })
    await savePayment(db, { month: '2024-03', paidAt: '2024-05-02', principalCents: 100, totalPaidCents: 120 })
    expect((await loadAll(db)).payments).toEqual([{ month: '2024-03', paidAt: '2024-05-02', principalCents: 100, totalPaidCents: 120 }])
    await deletePayment(db, '2024-03')
    expect((await loadAll(db)).payments).toEqual([])
  })
  test('cotação manual prevalece sobre a do Yahoo', async () => {
    await upsertQuote(db, { symbol: 'ITSA4.SA', priceCents: 1000, fetchedAt: 't1', source: 'yahoo' })
    await upsertQuote(db, { symbol: 'ITSA4.SA', priceCents: 1100, fetchedAt: 't2', source: 'yahoo' })
    expect((await loadAll(db)).quotes[0].priceCents).toBe(1100)
    await upsertQuote(db, { symbol: 'ITSA4.SA', priceCents: 900, fetchedAt: 't3', source: 'manual' })
    await upsertQuote(db, { symbol: 'ITSA4.SA', priceCents: 1200, fetchedAt: 't4', source: 'yahoo' })
    expect((await loadAll(db)).quotes).toEqual([{ symbol: 'ITSA4.SA', priceCents: 900, fetchedAt: 't3', source: 'manual' }])
    await deleteQuote(db, 'ITSA4.SA')
    expect((await loadAll(db)).quotes).toEqual([])
  })
  test('ativos manuais: sourceKey repetido é ignorado; id existente atualiza', async () => {
    const base = { name: 'CDB', assetClass: 'renda_fixa' as const, currency: 'BRL' as const, costCents: null, quoteSymbol: null, quantity: null, valueCents: 5000, updatedAt: '2024-01-01', sourceKey: 'pl:cdb' }
    const id = await saveManualAsset(db, base)
    expect(typeof id).toBe('string')
    expect(await saveManualAsset(db, base)).toEqual({ skipped: 'duplicada' })
    const compra = async () => (await loadAll(db)).manualAssets.find(x => x.id === id)?.purchaseDate
    await saveManualAsset(db, { ...base, id: id as string, purchaseDate: '2025-03-10' })
    expect(await compra()).toBe('2025-03-10')
    await saveManualAsset(db, { ...base, id: id as string, valueCents: 6000 })
    expect(await compra()).toBeNull()
    await saveManualAsset(db, { ...base, id: 'prev', name: 'Previdência BTG', assetClass: 'previdencia', sourceKey: null })
    expect((await loadAll(db)).manualAssets.find(x => x.id === 'prev')?.assetClass).toBe('previdencia')
    await db.execute('DELETE FROM manual_assets WHERE id = ?', ['prev'])
    const m = (await loadAll(db)).manualAssets
    expect(m).toHaveLength(1)
    expect(m[0]).toMatchObject({ id, valueCents: 6000 })
    await deleteManualAsset(db, id as string)
    expect((await loadAll(db)).manualAssets).toEqual([])
  })
  test('aliases', async () => {
    expect(await getAlias(db, 'ITAUSA PN')).toBeNull()
    await saveAlias(db, 'ITAUSA PN', 'itsa4')
    expect(await getAlias(db, 'ITAUSA PN')).toBe('ITSA4')
  })
})

describe('prejuízo inicial', () => {
  test('salva, troca e apaga o prejuízo a compensar informado', async () => {
    expect((await loadAll(db)).openingLoss).toBeNull()
    await saveOpeningLoss(db, { month: '2019-01', comumCents: 120_000, fiiCents: 5_000 })
    await saveOpeningLoss(db, { month: '2019-02', comumCents: 100_000, fiiCents: 0 })
    expect((await loadAll(db)).openingLoss).toEqual({ month: '2019-02', comumCents: 100_000, fiiCents: 0 })
    await saveOpeningLoss(db, null)
    expect((await loadAll(db)).openingLoss).toBeNull()
  })
})

describe('arquivo', () => {
  test('createLegacySqliteDb não reaplica a migração; createRawDb não tem tabelas', async () => {
    const p = tmpPath('t.db')
    await createLegacySqliteDb(p).execute("INSERT INTO meta (key, value) VALUES ('k', 'v')")
    expect(await createLegacySqliteDb(p).select("SELECT value FROM meta WHERE key = 'k'")).toEqual([{ value: 'v' }])
    await expect(createRawDb().select('SELECT * FROM meta')).rejects.toThrow()
  })
})

describe('config do aporte', () => {
  const padrao = { metasClasse: {}, perguntas: PERGUNTAS_PADRAO, respostas: {}, projecao: { metaCents: 100_000_000, taxaAnual: 0.10 } }

  test('banco novo traz os padrões', async () => {
    expect(await loadAll(db)).toMatchObject(padrao)
  })

  test('salvar de novo substitui o valor de cada chave', async () => {
    await saveMetasClasse(db, { FII: 100 })
    await savePerguntas(db, { acoes: [], fii: [] })
    await saveRespostas(db, { ITSA4: { a: true } })
    await saveProjecaoConfig(db, { metaCents: 1, taxaAnual: 0.05 })
    const ultimo = {
      metasClasse: { renda_fixa: 70, 'ETF RF': 30 },
      perguntas: { acoes: [{ id: 'x', criterio: 'c', texto: 't' }], fii: [] },
      respostas: { HGLG11: { b: false } },
      projecao: { metaCents: 200, taxaAnual: 0.08 },
    }
    await saveMetasClasse(db, ultimo.metasClasse)
    await savePerguntas(db, ultimo.perguntas)
    await saveRespostas(db, ultimo.respostas)
    await saveProjecaoConfig(db, ultimo.projecao)
    expect(await loadAll(db)).toMatchObject(ultimo)
  })

  test('JSON inválido cai no padrão', async () => {
    for (const key of ['carteira.metas_classe', 'diagrama.perguntas', 'diagrama.respostas', 'projecao.config']) {
      await db.execute('INSERT INTO meta (key, value) VALUES (?, ?)', [key, '{x'])
    }
    expect(await loadAll(db)).toMatchObject(padrao)
  })

  test('JSON válido com formato errado cai no padrão', async () => {
    for (const key of ['carteira.metas_classe', 'diagrama.perguntas', 'diagrama.respostas', 'projecao.config']) {
      await db.execute('INSERT INTO meta (key, value) VALUES (?, ?)', [key, 'null'])
    }
    expect(await loadAll(db)).toMatchObject(padrao)
  })

  test('classe desconhecida é descartada', async () => {
    await db.execute('INSERT INTO meta (key, value) VALUES (?, ?)', ['carteira.metas_classe', '{"FII":50,"nft":50,"toString":1}'])
    expect((await loadAll(db)).metasClasse).toEqual({ FII: 50 })
  })
})
