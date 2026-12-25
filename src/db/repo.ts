import type { Saque } from '../domain/reinvestimento.ts'
import { PERGUNTAS_PADRAO, type Perguntas, type Respostas } from '../domain/diagrama.ts'
import { normalizeTicker } from '../domain/ledger.ts'
import { META_PADRAO_CENTS, TAXA_PADRAO } from '../domain/projecao.ts'
import type { OpeningLoss } from '../domain/tax.ts'
import type { Cents, CorporateEvent, DarfPayment, Dividend, ISODate, Month, NewCorporateEvent, Trade } from '../domain/types.ts'
import { normalizeBroker } from '../domain/ledger.ts'
import type { Db } from './db.ts'
import { lerJson, saveJson } from './metaJson.ts'
import { loadCryptoBalances, loadRfMoves, loadRfPositions } from './rendaFixaRepo.ts'
import type { BankInvestmentRow, ClassKey, CryptoBalance, ManualAsset, Quote, RfMove, RfPosition } from '../domain/records.ts'

export interface Note { id: string; number: string; broker: string; tradeDate: ISODate; settleDate: ISODate; source: 'manual' | 'pdf' | 'planilha' | 'sem_nota'; sourceKey: string | null; label: string | null }
// proventos por cota dos últimos 12 meses segundo o Yahoo (reais, não centavos: FII paga frações de centavo); lastDate = data ex
export interface QuoteDividends { symbol: string; sum12m: number; lastAmount: number; lastDate: ISODate; fetchedAt: string }
// segment null = o Yahoo não tinha setor (não busca de novo)
export interface AssetSegment { symbol: string; segment: string | null; source: 'yahoo' | 'manual' /* manual prevalece e nunca é sobrescrito */ }
// meta de cada segmento dentro da classe da bolsa, em % (classe → segmento → %)
export type SegmentTargets = Record<string, Record<string, number>>
export interface Dataset { notes: Note[]; trades: Trade[]; events: CorporateEvent[]; dividends: Dividend[]; payments: DarfPayment[]; quotes: Quote[]; quoteDividends: QuoteDividends[]; segments: AssetSegment[]; segmentTargets: SegmentTargets; manualAssets: ManualAsset[]; rfMoves: RfMove[]; rfPositions: RfPosition[]; cryptoBalances: CryptoBalance[]; openingLoss: OpeningLoss | null; proventos: ProventosMode; saques: Saque[]; bankInvestments: BankInvestmentRow[]; metasClasse: MetasClasse; perguntas: Perguntas; respostas: Respostas; projecao: ProjecaoConfig }
export type MetasClasse = Partial<Record<ClassKey, number>>
export interface ProjecaoConfig { metaCents: Cents; taxaAnual: number }

// Record exaustivo: classe nova em ClassKey quebra o tsc aqui
const CLASSES: Record<ClassKey, true> = { Ação: true, FII: true, ETF: true, BDR: true, 'ETF RF': true, renda_fixa: true, previdencia: true, exterior: true, cripto: true, dolar: true, outro: true }

// o que a pessoa faz com os proventos: reinvestir (entram na caixinha que paga as próximas compras) ou sacar
export type ProventosMode = 'reinvisto' | 'saco'

type TradeInput = Omit<Trade, 'id' | 'noteId' | 'broker' | 'tradeDate' | 'settleDate'>
type NoteInput = Omit<Note, 'id'>

export async function loadAll(db: Db): Promise<Dataset> {
  const [notes, trades, events, dividends, payments, quotes, quoteDividends, segments, manualAssets, rfMoves, rfPositions, cryptoBalances, opening, proventos, bankInvestments, targets, metas, perguntas, respostas, projecao, saques] = await Promise.all([
    db.select<Note>('SELECT id, number, broker, trade_date AS "tradeDate", settle_date AS "settleDate", source, source_key AS "sourceKey", label FROM notes ORDER BY trade_date, number'),
    db.select<Trade>(`SELECT t.id, t.note_id AS "noteId", t.seq, n.broker, n.trade_date AS "tradeDate", n.settle_date AS "settleDate", t.side, t.asset_type AS "assetType",
        t.ticker, t.qty, t.price_cents AS "priceCents", t.fees_cents AS "feesCents", t.irrf_cents AS "irrfCents"
      FROM trades t JOIN notes n ON n.id = t.note_id ORDER BY n.trade_date, n.number, t.seq`),
    db.select<{ id: string; kind: CorporateEvent['kind']; ticker: string; newTicker: string | null; date: string; qtyDelta: number | null; unitCostCents: number | null }>(
      'SELECT id, kind, ticker, new_ticker AS "newTicker", date, qty_delta AS "qtyDelta", unit_cost_cents AS "unitCostCents" FROM corporate_events ORDER BY date, id'),
    db.select<Dividend>('SELECT id, ticker, kind, pay_date AS "payDate", amount_cents AS "amountCents", broker, source, source_key AS "sourceKey" FROM dividends ORDER BY pay_date, id'),
    db.select<DarfPayment>('SELECT month, paid_at AS "paidAt", principal_cents AS "principalCents", total_paid_cents AS "totalPaidCents" FROM darf_payments ORDER BY month'),
    db.select<Quote>('SELECT symbol, price_cents AS "priceCents", fetched_at AS "fetchedAt", source FROM quotes ORDER BY symbol'),
    db.select<QuoteDividends>('SELECT symbol, sum_12m AS sum12m, last_amount AS "lastAmount", last_date AS "lastDate", fetched_at AS "fetchedAt" FROM quote_dividends ORDER BY symbol'),
    db.select<AssetSegment>('SELECT symbol, segment, source FROM asset_segments ORDER BY symbol'),
    db.select<ManualAsset>('SELECT id, name, asset_class AS "assetClass", currency, cost_cents AS "costCents", quote_symbol AS "quoteSymbol", quantity, value_cents AS "valueCents", updated_at AS "updatedAt", source_key AS "sourceKey", purchase_date AS "purchaseDate" FROM manual_assets ORDER BY name'),
    loadRfMoves(db), loadRfPositions(db), loadCryptoBalances(db),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [OPENING_LOSS_KEY]),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'investimentos.proventos'"),
    db.select<BankInvestmentRow>('SELECT id, item_id AS "itemId", name, type, subtype, balance_cents AS "balanceCents", cost_cents AS "costCents", fetched_at AS "fetchedAt" FROM pluggy_investments ORDER BY name'),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [SEGMENT_TARGETS_KEY]),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [METAS_CLASSE_KEY]),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [PERGUNTAS_KEY]),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [RESPOSTAS_KEY]),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [PROJECAO_KEY]),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [SAQUES_KEY]),
  ])
  return {
    notes, trades, dividends, payments, quotes, quoteDividends, segments, manualAssets, rfMoves, rfPositions, cryptoBalances,
    openingLoss: opening.length ? JSON.parse(opening[0].value) as OpeningLoss : null,
    proventos: proventos[0]?.value === 'saco' ? 'saco' : 'reinvisto', bankInvestments,
    saques: lerJson<Saque[]>(saques, [], v => Array.isArray(v) ? v.filter(s => s && typeof s.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && Number.isSafeInteger(s.amountCents) && s.amountCents > 0) : []),
    segmentTargets: targets.length ? JSON.parse(targets[0].value) as SegmentTargets : {},
    metasClasse: lerJson<MetasClasse>(metas, {}, v => Object.fromEntries(Object.entries(v).filter(([k, pct]) => Object.hasOwn(CLASSES, k) && Number.isFinite(pct)))),
    perguntas: lerJson(perguntas, PERGUNTAS_PADRAO, v => Array.isArray(v.acoes) && Array.isArray(v.fii) ? v : PERGUNTAS_PADRAO),
    respostas: lerJson<Respostas>(respostas, {}, v => v && typeof v === 'object' ? v : {}),
    projecao: lerJson(projecao, { metaCents: META_PADRAO_CENTS, taxaAnual: TAXA_PADRAO }, v => ({
      metaCents: Number.isFinite(v.metaCents) ? v.metaCents : META_PADRAO_CENTS,
      taxaAnual: Number.isFinite(v.taxaAnual) ? v.taxaAnual : TAXA_PADRAO,
    })),
    events: events.map(e => {
      if (e.kind === 'mudanca_ticker') {
        const event = { id: e.id, kind: e.kind, ticker: e.ticker, newTicker: e.newTicker!, date: e.date }
        // Na conversão, as colunas guardam a quantidade recebida e o custo total da nova posição.
        return e.qtyDelta === null || e.unitCostCents === null ? event
          : { ...event, conversion: { qty: e.qtyDelta, costCents: e.unitCostCents } }
      }
      if (e.kind === 'bonificacao') return { id: e.id, kind: e.kind, ticker: e.ticker, date: e.date, qtyDelta: e.qtyDelta!, unitCostCents: e.unitCostCents }
      return { id: e.id, kind: e.kind, ticker: e.ticker, date: e.date, qtyDelta: e.qtyDelta! }
    }),
  }
}

async function insertNote(db: Db, id: string, note: NoteInput, trades: (TradeInput & { id?: string })[]) {
  await db.execute(
    'INSERT INTO notes (id, number, broker, trade_date, settle_date, source, source_key, label) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, note.number, normalizeBroker(note.broker), note.tradeDate, note.settleDate, note.source, note.sourceKey, note.label],
  )
  if (!trades.length) return
  try {
    await addTrades(db, id, trades)
  } catch (e) {
    await db.execute('DELETE FROM notes WHERE id = ?', [id])
    throw e
  }
}

/** Acrescenta operações a uma nota que já existe (ex. dia da B3 importado antes, completado por uma Negociação mais nova). */
export async function addTrades(db: Db, noteId: string, trades: (TradeInput & { id?: string })[]): Promise<void> {
  await db.execute(
    `INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES ${trades.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
    trades.flatMap(t => [t.id ?? crypto.randomUUID(), noteId, t.seq, t.side, t.assetType, normalizeTicker(t.ticker), t.qty, t.priceCents, t.feesCents, t.irrfCents]),
  )
}

export async function saveNote(db: Db, note: NoteInput, trades: TradeInput[]): Promise<{ id: string } | { skipped: 'duplicada' }> {
  const dup = await db.select(
    'SELECT 1 FROM notes WHERE (broker = ? AND number = ? AND trade_date = ?) OR (source_key IS NOT NULL AND source_key = ?)',
    [normalizeBroker(note.broker), note.number, note.tradeDate, note.sourceKey],
  )
  if (dup.length) return { skipped: 'duplicada' }
  const id = crypto.randomUUID()
  await insertNote(db, id, note, trades)
  if (note.source === 'pdf' || note.source === 'manual') {
    try {
      await dropAutoTrades(db, note.tradeDate, trades)
    } catch (e) {
      await deleteNote(db, id) // sem isto, replaceNote regravaria a original ao lado da nova
      throw e
    }
  }
  return { id }
}

/** A nota tem as taxas certas: some a mesma operação (dia, ticker, lado, quantidade) vinda da Negociação da B3 ou da Pluggy, uma por uma. */
async function dropAutoTrades(db: Db, date: ISODate, trades: TradeInput[]) {
  const auto = await db.select<{ id: string; noteId: string; ticker: string; side: string; qty: number }>(
    `SELECT t.id, t.note_id AS "noteId", t.ticker, t.side, t.qty FROM trades t JOIN notes n ON n.id = t.note_id
      WHERE n.trade_date = ? AND n.source = 'sem_nota' AND (n.source_key ILIKE 'b3neg:%' OR n.source_key ILIKE 'pluggy:%') ORDER BY n.source_key, t.seq`, [date])
  const gone = trades.flatMap(t => {
    const i = auto.findIndex(a => a.ticker === normalizeTicker(t.ticker) && a.side === t.side && a.qty === t.qty)
    return i < 0 ? [] : auto.splice(i, 1)
  })
  if (!gone.length) return
  await db.execute(`DELETE FROM trades WHERE id IN (${gone.map(() => '?').join(', ')})`, gone.map(g => g.id))
  const notes = [...new Set(gone.map(g => g.noteId))]
  await db.execute(`DELETE FROM notes WHERE id IN (${notes.map(() => '?').join(', ')}) AND NOT EXISTS (SELECT 1 FROM trades WHERE note_id = notes.id)`, notes)
}

const BROKERS_KEY = 'reparo.corretoras'
const BROKERS_VERSION = '1' // suba quando normalizeBroker mudar, para a rotina rodar de novo

/** Versões antigas gravavam por extenso as corretoras fora de CLEAR/INTER/BTG ('XP INVESTIMENTOS CCTVM S/A');
 * sem passar à chave curta, a mesma Negociação da B3 reimportada viraria outra nota. Roda uma vez por versão.
 * Se a nota com a chave curta já existe (mesmo número e data): se ela já tem todas as operações, a por extenso some;
 * com operações diferentes ficam as duas e entra em `conflicts`, para a pessoa conferir. */
export async function renormalizeBrokers(db: Db): Promise<{ conflicts: number }> {
  const [done] = await db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [BROKERS_KEY])
  if (done?.value === BROKERS_VERSION) return { conflicts: 0 }
  let conflicts = 0
  type TradeRow = { ticker: string; side: string; qty: number; price_cents: number }
  const same = (a: TradeRow, b: TradeRow) => a.ticker === b.ticker && a.side === b.side && a.qty === b.qty && a.price_cents === b.price_cents
  const tradesOf = (id: string) => db.select<TradeRow>('SELECT ticker, side, qty, price_cents FROM trades WHERE note_id = ?', [id])
  const notes = await db.select<{ id: string; number: string; broker: string; trade_date: string }>('SELECT id, number, broker, trade_date FROM notes')
  for (const n of notes) {
    const key = normalizeBroker(n.broker)
    if (key === n.broker) continue
    const [target] = await db.select<{ id: string }>('SELECT id FROM notes WHERE broker = ? AND number = ? AND trade_date = ?', [key, n.number, n.trade_date])
    if (!target) {
      await db.execute('UPDATE notes SET broker = ?, source_key = replace(source_key, ?, ?) WHERE id = ?', [key, `:${n.broker}`, `:${key}`, n.id])
      continue
    }
    const pool = await tradesOf(target.id)
    // cada operação da por extenso precisa de uma igual (e ainda não usada) na curta
    const dup = (await tradesOf(n.id)).every(t => {
      const i = pool.findIndex(o => same(o, t))
      if (i >= 0) pool.splice(i, 1)
      return i >= 0
    })
    if (dup) await db.execute('DELETE FROM notes WHERE id = ?', [n.id])
    else conflicts++
  }
  const rows = await db.select<{ b: string }>('SELECT broker AS b FROM dividends WHERE broker IS NOT NULL UNION SELECT code FROM brokers')
  for (const { b } of rows) {
    const key = normalizeBroker(b)
    if (key === b) continue
    await db.execute('UPDATE dividends SET broker = ? WHERE broker = ?', [key, b])
    // se o cadastro do IR já existe com a chave curta, fica o que já estava
    await db.execute('UPDATE brokers SET code = ? WHERE code = ? AND NOT EXISTS (SELECT 1 FROM brokers WHERE code = ?)', [key, b, key])
  }
  await db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [BROKERS_KEY, BROKERS_VERSION])
  return { conflicts }
}

export async function deleteNote(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM notes WHERE id = ?', [id])
}

export async function replaceNote(db: Db, id: string, note: NoteInput, trades: TradeInput[]): Promise<{ id: string }> {
  const { notes, trades: old } = await loadAll(db)
  const orig = notes.find(n => n.id === id)
  if (!orig) throw new Error('Nota não encontrada')
  await deleteNote(db, id)
  try {
    const r = await saveNote(db, note, trades)
    if ('id' in r) return r
    throw new Error('Já existe outra nota com a mesma corretora, número e data')
  } catch (e) {
    await insertNote(db, id, orig, old.filter(t => t.noteId === id)) // regrava o original
    throw e
  }
}

export async function saveEvent(db: Db, e: NewCorporateEvent & { sourceKey?: string }): Promise<{ id: string } | { skipped: 'duplicada' }> {
  if (e.sourceKey && (await db.select('SELECT 1 FROM corporate_events WHERE source_key = ?', [e.sourceKey])).length) return { skipped: 'duplicada' }
  const conversion = e.kind === 'mudanca_ticker' ? e.conversion : undefined
  if (conversion && (!Number.isSafeInteger(conversion.qty) || conversion.qty <= 0 || !Number.isSafeInteger(conversion.costCents) || conversion.costCents < 0)) {
    throw new Error('Informe uma quantidade positiva e um custo total válido para a conversão.')
  }
  const id = crypto.randomUUID()
  await db.execute(
    'INSERT INTO corporate_events (id, kind, ticker, new_ticker, date, qty_delta, unit_cost_cents, source_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, e.kind, normalizeTicker(e.ticker), e.kind === 'mudanca_ticker' ? normalizeTicker(e.newTicker) : null, e.date,
      e.kind === 'mudanca_ticker' ? conversion?.qty ?? null : e.qtyDelta,
      e.kind === 'bonificacao' ? e.unitCostCents : conversion?.costCents ?? null, e.sourceKey ?? null],
  )
  return { id }
}

export async function deleteEvent(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM corporate_events WHERE id = ?', [id])
}

export async function setBonificacaoCost(db: Db, id: string, unitCostCents: Cents): Promise<void> {
  await db.execute("UPDATE corporate_events SET unit_cost_cents = ? WHERE id = ? AND kind = 'bonificacao'", [unitCostCents, id])
}

export async function upsertDividends(db: Db, list: Omit<Dividend, 'id'>[]): Promise<{ inserted: number; skipped: number; replaced: number }> {
  const out = { inserted: 0, skipped: 0, replaced: 0 }
  for (const d of list) {
    const ticker = normalizeTicker(d.ticker)
    const month = d.payDate.slice(0, 7)
    if (d.sourceKey && (await db.select('SELECT 1 FROM dividends WHERE source_key = ?', [d.sourceKey])).length) { out.skipped++; continue }
    // O mesmo provento vem tanto na Movimentação (b3:) quanto em Proventos Recebidos (b3prov:): o segundo relatório é pulado.
    const prefix = d.sourceKey?.split(':')[0]
    if (d.source === 'b3' && (await db.select("SELECT 1 FROM dividends WHERE source = 'b3' AND ticker = ? AND kind = ? AND pay_date = ? AND amount_cents = ? AND coalesce(broker, '') = ? AND source_key NOT ILIKE ?", [ticker, d.kind, d.payDate, d.amountCents, d.broker ?? '', `${prefix}:%`])).length) { out.skipped++; continue }
    // O extrato da B3 é mais preciso que a grade manual: B3 substitui planilha do mesmo ticker/mês, nunca o contrário.
    if (d.source === 'planilha' && (await db.select("SELECT 1 FROM dividends WHERE source = 'b3' AND ticker = ? AND substr(pay_date, 1, 7) = ?", [ticker, month])).length) { out.skipped++; continue }
    if (d.source === 'b3') out.replaced += (await db.execute("DELETE FROM dividends WHERE source = 'planilha' AND ticker = ? AND substr(pay_date, 1, 7) = ?", [ticker, month])).rowsAffected
    await db.execute(
      'INSERT INTO dividends (id, ticker, kind, pay_date, amount_cents, broker, source, source_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [crypto.randomUUID(), ticker, d.kind, d.payDate, d.amountCents, d.broker, d.source, d.sourceKey],
    )
    out.inserted++
  }
  return out
}

export async function deleteDividend(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM dividends WHERE id = ?', [id])
}

export async function savePayment(db: Db, p: DarfPayment): Promise<void> {
  await db.execute(`INSERT INTO darf_payments (month, paid_at, principal_cents, total_paid_cents) VALUES (?, ?, ?, ?)
    ON CONFLICT (owner_id, month) DO UPDATE SET paid_at = excluded.paid_at, principal_cents = excluded.principal_cents, total_paid_cents = excluded.total_paid_cents`, [p.month, p.paidAt, p.principalCents, p.totalPaidCents])
}

/** Troca os investimentos de um item pelos da última leitura: o que sumiu na Pluggy (resgatado) some daqui também. */
export async function replaceBankInvestments(db: Db, itemId: string, rows: BankInvestmentRow[]): Promise<void> {
  await db.execute('DELETE FROM pluggy_investments WHERE item_id = ?', [itemId])
  for (const r of rows) await db.execute(`INSERT INTO pluggy_investments (id, item_id, name, type, subtype, balance_cents, cost_cents, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (owner_id, id) DO UPDATE SET item_id = excluded.item_id, name = excluded.name, type = excluded.type, subtype = excluded.subtype, balance_cents = excluded.balance_cents, cost_cents = excluded.cost_cents, fetched_at = excluded.fetched_at`,
    [r.id, r.itemId, r.name, r.type, r.subtype, r.balanceCents, r.costCents, r.fetchedAt])
}

export async function saveProventosMode(db: Db, mode: ProventosMode): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('investimentos.proventos', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [mode])
}

const SAQUES_KEY = 'investimentos.saques_proventos'

/** Saques de proventos: a lista inteira, a cada mudança. */
export const saveSaques = (db: Db, s: Saque[]) => saveJson(db, SAQUES_KEY, s)

const OPENING_LOSS_KEY = 'imposto.prejuizo_inicial'

/** Prejuízo a compensar informado à mão (anos antes do relatório da B3); null apaga. */
export async function saveOpeningLoss(db: Db, v: OpeningLoss | null): Promise<void> {
  if (!v) await db.execute('DELETE FROM meta WHERE key = ?', [OPENING_LOSS_KEY])
  else await saveJson(db, OPENING_LOSS_KEY, v)
}

const SEGMENT_TARGETS_KEY = 'carteira.metas_segmento'

export async function saveSegmentTargets(db: Db, t: SegmentTargets): Promise<void> {
  await saveJson(db, SEGMENT_TARGETS_KEY, t)
}

const METAS_CLASSE_KEY = 'carteira.metas_classe'
const PERGUNTAS_KEY = 'diagrama.perguntas'
const RESPOSTAS_KEY = 'diagrama.respostas'
const PROJECAO_KEY = 'projecao.config'

export const saveMetasClasse = (db: Db, m: MetasClasse) => saveJson(db, METAS_CLASSE_KEY, m)
export const savePerguntas = (db: Db, p: Perguntas) => saveJson(db, PERGUNTAS_KEY, p)
export const saveRespostas = (db: Db, r: Respostas) => saveJson(db, RESPOSTAS_KEY, r)
export const saveProjecaoConfig = (db: Db, c: ProjecaoConfig) => saveJson(db, PROJECAO_KEY, c)

export async function deletePayment(db: Db, month: Month): Promise<void> {
  await db.execute('DELETE FROM darf_payments WHERE month = ?', [month])
}

export async function upsertQuote(db: Db, q: Quote): Promise<void> {
  // A cotação manual nunca é sobrescrita por uma do Yahoo.
  await db.execute(
    `INSERT INTO quotes (symbol, price_cents, fetched_at, source) VALUES (?, ?, ?, ?)
     ON CONFLICT (owner_id, symbol) DO UPDATE SET price_cents = excluded.price_cents, fetched_at = excluded.fetched_at, source = excluded.source
     WHERE excluded.source = 'manual' OR quotes.source <> 'manual'`,
    [q.symbol, q.priceCents, q.fetchedAt, q.source],
  )
}

/** Grava os proventos do ativo; null apaga (não pagou nada em 12 meses), para não ficar DY velho na tela. */
export async function saveQuoteDividends(db: Db, symbol: string, d: Omit<QuoteDividends, 'symbol'> | null): Promise<void> {
  if (!d) return void await db.execute('DELETE FROM quote_dividends WHERE symbol = ?', [symbol])
  await db.execute(`INSERT INTO quote_dividends (symbol, sum_12m, last_amount, last_date, fetched_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (owner_id, symbol) DO UPDATE SET sum_12m = excluded.sum_12m, last_amount = excluded.last_amount, last_date = excluded.last_date, fetched_at = excluded.fetched_at`,
    [symbol, d.sum12m, d.lastAmount, d.lastDate, d.fetchedAt])
}

export async function saveSegment(db: Db, s: AssetSegment): Promise<void> {
  // o segmento digitado à mão nunca é sobrescrito pelo do Yahoo
  await db.execute(
    `INSERT INTO asset_segments (symbol, segment, source) VALUES (?, ?, ?)
     ON CONFLICT (owner_id, symbol) DO UPDATE SET segment = excluded.segment, source = excluded.source
     WHERE excluded.source = 'manual' OR asset_segments.source <> 'manual'`,
    [s.symbol, s.segment, s.source],
  )
}

export async function deleteSegment(db: Db, symbol: string): Promise<void> {
  await db.execute('DELETE FROM asset_segments WHERE symbol = ?', [symbol])
}

export async function deleteQuote(db: Db, symbol: string): Promise<void> {
  await db.execute('DELETE FROM quotes WHERE symbol = ?', [symbol])
}

export async function saveManualAsset(db: Db, a: Omit<ManualAsset, 'id'> & { id?: string }): Promise<string | { skipped: 'duplicada' }> {
  if (!a.id && a.sourceKey && (await db.select('SELECT 1 FROM manual_assets WHERE source_key = ?', [a.sourceKey])).length) return { skipped: 'duplicada' }
  const id = a.id ?? crypto.randomUUID()
  await db.execute(
    `INSERT INTO manual_assets (id, name, asset_class, currency, cost_cents, quote_symbol, quantity, value_cents, updated_at, source_key, purchase_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (owner_id, id) DO UPDATE SET name = excluded.name, asset_class = excluded.asset_class, currency = excluded.currency, cost_cents = excluded.cost_cents,
       quote_symbol = excluded.quote_symbol, quantity = excluded.quantity, value_cents = excluded.value_cents, updated_at = excluded.updated_at, source_key = excluded.source_key, purchase_date = excluded.purchase_date`,
    [id, a.name, a.assetClass, a.currency, a.costCents, a.quoteSymbol, a.quantity, a.valueCents, a.updatedAt, a.sourceKey, a.purchaseDate ?? null],
  )
  return id
}

export async function deleteManualAsset(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM manual_assets WHERE id = ?', [id])
}

export async function getAlias(db: Db, spec: string): Promise<string | null> {
  return (await db.select<{ ticker: string }>('SELECT ticker FROM ticker_aliases WHERE spec = ?', [spec]))[0]?.ticker ?? null
}

export async function saveAlias(db: Db, spec: string, ticker: string): Promise<void> {
  await db.execute('INSERT INTO ticker_aliases (spec, ticker) VALUES (?, ?) ON CONFLICT (owner_id, spec) DO UPDATE SET ticker = excluded.ticker', [spec, normalizeTicker(ticker)])
}
