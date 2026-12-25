import { addMonths, formatCents, monthOf } from '../../domain/money'
import { replay } from '../../domain/ledger'
import type { Portfolio } from '../../domain/portfolio'
import type { Cents, CorporateEvent, Dividend, DividendKind, ISODate, Month, Trade } from '../../domain/types'
import { BOLSA, carteiraClasses } from '../carteira/build'
import { SERIES, TINT } from '../../ui/palette'
import type { AssetSegment, Dataset } from '../../db/repo'
import { reinvested } from '../../domain/reinvestimento'
import { rfAppliedByMonth } from '../../domain/rendaFixa'
import { yahooSymbol } from '../../domain/ledger'

const CLASS_LABEL: Record<string, string> = { 'ETF RF': 'ETF de renda fixa', renda_fixa: 'Renda fixa', previdencia: 'Previdência', cripto: 'Cripto', dolar: 'Dólar', exterior: 'Exterior', outro: 'Outros' }
export const classLabel = (c: string) => CLASS_LABEL[c] ?? c
// Cor fixa por classe (barra empilhada, bolinhas e o quadradinho do ticker), igual no Resumo e na Declaração.
// cor fixa por classe (segue a classe, não a posição), na ordem validada da paleta
const CLASS_COLOR: Record<string, string> = { renda_fixa: SERIES[0], 'ETF RF': SERIES[0], Ação: SERIES[1], FII: SERIES[2], ETF: SERIES[3], BDR: SERIES[4], cripto: SERIES[5], exterior: SERIES[6], dolar: SERIES[7], outro: TINT.cinza }
export const classColor = (c: string) => CLASS_COLOR[c] ?? TINT.cinza

const lastN = (lastMonth: Month, n: number) => Array.from({ length: n }, (_, i) => addMonths(lastMonth, i - n + 1))

/** Custo da posição aberta no fim de cada mês (replay até o último dia). Ativos manuais não têm histórico. */
export function investedByMonth(trades: Trade[], events: CorporateEvent[], lastMonth: Month, n: number): { month: Month; cents: Cents }[] {
  return lastN(lastMonth, n).map(month => {
    // "-31" serve de limite mesmo em meses curtos: a comparação é de texto.
    const end = `${month}-31`
    const r = replay(trades.filter(t => t.tradeDate <= end), events.filter(e => e.date <= end))
    return { month, cents: r.positions.filter(p => p.qty > 0).reduce((s, p) => s + p.totalCostCents, 0) }
  })
}

export interface Compra { date: ISODate; cents: Cents }

/** Compras no exterior com data (em real pelo dólar de hoje, como no Patrimônio) e o aportado das que estão sem data. */
export function comprasExterior(p: Pick<Portfolio, 'manual'>): { exterior: Compra[]; semDataCents: Cents } {
  const ext = p.manual.filter(m => m.assetClass === 'exterior' && m.valueCents !== null && m.costCents)
  return {
    exterior: ext.flatMap(m => (m.purchaseDate ? [{ date: m.purchaseDate, cents: m.costCents! }] : [])),
    semDataCents: ext.reduce((s, m) => s + (m.purchaseDate ? 0 : m.costCents!), 0),
  }
}

/** O que saiu do bolso, acumulado mês a mês: bolsa (sem o reinvestido) + renda fixa aplicada (com os ETFs de RF) + exterior com data. */
export function serieAportes(d: Pick<Dataset, 'trades' | 'events' | 'dividends' | 'rfMoves' | 'proventos'> & Partial<Pick<Dataset, 'saques'>> & { exterior: Compra[] }, lastMonth: Month, n: number): { bolsa: Cents[]; rf: Cents[]; exterior: Cents[]; total: Cents[] } {
  const bolsa = investedByMonth(d.trades.filter(t => t.assetType !== 'ETF RF'), d.events, lastMonth, n)
    .map(m => (d.proventos === 'reinvisto' ? Math.max(0, m.cents - Math.min(m.cents, reinvested(d.trades, d.dividends, `${m.month}-31`, d.saques).reinvestedCents)) : m.cents))
  const etfRf = investedByMonth(d.trades.filter(t => t.assetType === 'ETF RF'), d.events, lastMonth, n)
  const rf = rfAppliedByMonth(d.rfMoves, lastMonth, n).map((m, i) => m.cents + etfRf[i].cents)
  const exterior = lastN(lastMonth, n).map(m => d.exterior.reduce((s, c) => s + (c.date.slice(0, 7) <= m ? c.cents : 0), 0))
  return { bolsa, rf, exterior, total: bolsa.map((c, i) => c + rf[i] + exterior[i]) }
}

export type Periodo = '3m' | '12m' | '5a' | 'inicio'

/** Mês da primeira compra na bolsa ou no exterior ou aplicação na renda fixa; null sem nenhuma. */
export const primeiroMes = (d: Pick<Dataset, 'trades' | 'rfMoves'> & { exterior: Compra[] }): Month | null =>
  [...d.trades.map(t => t.tradeDate), ...d.rfMoves.map(m => m.date), ...d.exterior.map(c => c.date)].reduce<string | null>((min, x) => (min === null || x < min ? x : min), null)?.slice(0, 7) ?? null

/** Pontos do gráfico (um por mês, até o atual). 5 anos e "desde o início" não começam antes da primeira compra; aí `doInicio` é true. */
export function pontosDoPeriodo(periodo: Periodo, inicio: Month | null, atual: Month): { n: number; doInicio: boolean } {
  if (periodo === '3m' || periodo === '12m') return { n: periodo === '3m' ? 4 : 13, doInicio: false }
  const idx = (m: Month) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5))
  const todos = Math.max(2, idx(atual) - idx(inicio ?? atual) + 1)
  return periodo === '5a' && todos > 61 ? { n: 61, doInicio: false } : { n: todos, doInicio: true }
}

export interface Aporte { label: string; bolsa: Cents; rf: Cents; exterior: Cents }

/** Quanto entrou do bolso em cada mês, já sem as retiradas (negativo: saiu mais do que entrou): a variação da série "saiu do bolso", então a soma fecha com ela.
 * Num período que não é do início, o 1º mês é só a partida e não entra. */
export function aportesPorMes(serie: { bolsa: Cents[]; rf: Cents[]; exterior: Cents[] }, months: Month[], doInicio: boolean): Aporte[] {
  const dif = (v: Cents[], i: number) => v[i] - (v[i - 1] ?? 0)
  return months.map((label, i) => ({ label, bolsa: dif(serie.bolsa, i), rf: dif(serie.rf, i), exterior: dif(serie.exterior, i) })).slice(doInicio ? 0 : 1)
}

/** Soma os meses por ano. */
export function porAno(meses: Aporte[]): Aporte[] {
  const out = new Map<string, Aporte>()
  for (const m of meses) {
    const label = m.label.slice(0, 4), a = out.get(label) ?? { label, bolsa: 0, rf: 0, exterior: 0 }
    out.set(label, { label, bolsa: a.bolsa + m.bolsa, rf: a.rf + m.rf, exterior: a.exterior + m.exterior })
  }
  return [...out.values()]
}

export function dividendsByMonth(dividends: Dividend[], lastMonth: Month, n: number): { month: Month; byKind: Record<DividendKind, Cents> }[] {
  const out = lastN(lastMonth, n).map(month => ({ month, byKind: { Rendimento: 0, Dividendo: 0, JCP: 0 } as Record<DividendKind, Cents> }))
  for (const d of dividends) {
    const m = out.find(x => x.month === monthOf(d.payDate))
    if (m) m.byKind[d.kind] += d.amountCents
  }
  return out
}

/** `cls` é o rótulo mostrado; `clsKey` a chave da cor. */
export function topPositions(p: Portfolio, n: number): { name: string; cls: string; clsKey: string; valueCents: Cents; pct: number; varPct: number | null; manual: boolean }[] {
  const pct = (v: Cents) => (p.totalValueCents > 0 ? v / p.totalValueCents : 0)
  return [
    ...p.rows.flatMap(r => (r.valueCents === null ? [] : [{ name: r.ticker, cls: r.assetType as string, clsKey: r.assetType === 'ETF RF' ? 'renda_fixa' : r.assetType as string, valueCents: r.valueCents, pct: pct(r.valueCents), varPct: r.varPct, manual: false }])),
    ...p.manual.flatMap(m => (m.valueCents === null ? [] : [{ name: m.name, cls: classLabel(m.assetClass), clsKey: m.assetClass, valueCents: m.valueCents, pct: pct(m.valueCents), varPct: m.costCents ? (m.valueCents - m.costCents) / m.costCents : null, manual: true }])),
    ...(p.rf ?? []).flatMap(h => (h.closed || h.valueCents === null ? [] : [{ name: h.name, cls: classLabel('renda_fixa'), clsKey: 'renda_fixa', valueCents: h.valueCents, pct: pct(h.valueCents), varPct: h.gainPct, manual: false }])),
    ...(p.crypto ?? []).flatMap(c => (c.valueCents === null ? [] : [{ name: c.asset, cls: classLabel('cripto'), clsKey: 'cripto', valueCents: c.valueCents, pct: pct(c.valueCents), varPct: c.costCents ? (c.valueCents - c.costCents) / c.costCents : null, manual: false }])),
  ].sort((a, b) => b.valueCents - a.valueCents).slice(0, n)
}

/** Quanto os proventos (média mensal dos últimos 12 meses) cobrem do gasto médio dos meses que têm gasto. */
export function passiveCoverage(dividends12mCents: Cents, monthlySpentCents: Cents[]): { pct: number; avgDividendsCents: Cents; avgSpentCents: Cents; gapCents: Cents } | null {
  const months = monthlySpentCents.filter(c => c > 0)
  if (!months.length) return null
  const avgSpentCents = Math.round(months.reduce((s, c) => s + c, 0) / months.length)
  const avgDividendsCents = Math.round(dividends12mCents / 12)
  return { pct: avgDividendsCents / avgSpentCents, avgDividendsCents, avgSpentCents, gapCents: Math.max(0, avgSpentCents - avgDividendsCents) }
}

export type BucketKey = 'bolsa' | 'renda_fixa' | 'previdencia' | 'exterior' | 'cripto' | 'dolar' | 'outro'
export interface MoneyBucket { key: BucketKey; label: string; valueCents: Cents; pct: number; gainCents: Cents | null; gainPct: number | null; usdGain: boolean; note: string }

/** "Onde está seu dinheiro": bolsa (ações, FIIs, ETFs, BDRs), renda fixa, previdência, exterior, cripto e dólar; só os que têm valor. */
export function moneyBuckets(p: Portfolio, ctx: { cryptoAt: string | null; dollarCents: Cents | null }): MoneyBucket[] {
  const classes = carteiraClasses(p)
  const of = (keys: string[]) => classes.filter(c => keys.includes(c.key))
  const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
  const notes: Record<BucketKey, string> = {
    bolsa: 'ações, FIIs, ETFs, BDRs',
    renda_fixa: ((n: number) => `${n} ${n === 1 ? 'título' : 'títulos'}`)(of(['renda_fixa'])[0]?.count ?? 0),
    previdencia: 'PGBL e VGBL',
    exterior: `US$ ${formatCents(p.manual.reduce((s, m) => s + (m.usdCents ?? 0), 0))}`,
    cripto: ctx.cryptoAt ? `Binance, ${hhmm(ctx.cryptoAt)}` : 'informado à mão',
    dolar: ctx.dollarCents ? `dólar R$ ${formatCents(ctx.dollarCents)}` : 'sem cotação do dólar',
    outro: 'ativos manuais',
  }
  const parts: [BucketKey, string, string[]][] = [['bolsa', 'Bolsa', BOLSA], ['renda_fixa', 'Renda fixa', ['renda_fixa']], ['previdencia', 'Previdência', ['previdencia']], ['exterior', 'Exterior', ['exterior']], ['cripto', 'Cripto', ['cripto']], ['dolar', 'Dólar', ['dolar']], ['outro', 'Outros', ['outro']]]
  return parts.map(([key, label, keys]) => {
    const list = of(keys)
    const valueCents = list.reduce((s, c) => s + c.valueCents, 0)
    const known = list.filter(c => c.gainCents !== null)
    const gainCents = known.length ? known.reduce((s, c) => s + c.gainCents!, 0) : null
    const base = known.reduce((s, c) => s + (c.costCents ?? 0), 0)
    const gainPct = key === 'exterior' ? list[0]?.gainPct ?? null : gainCents === null || !base ? null : gainCents / base
    return { key, label, valueCents, pct: p.totalValueCents > 0 ? valueCents / p.totalValueCents : 0, gainCents, gainPct, usdGain: key === 'exterior', note: notes[key] }
  }).filter(b => b.valueCents > 0)
}

// segmentos de FII que o Yahoo não sabe dizer; a lista do campo também traz os já usados (setores das ações etc.)
export const FII_SEGMENTS = ['Papel', 'Logística', 'Shoppings', 'Lajes corporativas', 'Renda urbana', 'Híbrido', 'Fundo de fundos', 'Residencial', 'Agro', 'Hotéis', 'Hospitais']

export interface SegmentSlice { segment: string | null /* null = sem segmento */; valueCents: Cents; pct: number; targetPct: number | null; gapCents: Cents | null /* + falta aportar, − acima da meta */ }

/** A classe da bolsa repartida por segmento, com a meta em % e quanto falta (ou sobra) para ela no total de hoje. Segmento só com meta aparece com 0. */
export function segmentSlices(p: Portfolio, cls: string, segments: AssetSegment[], targets: Record<string, number> = {}): SegmentSlice[] {
  const seg = new Map(segments.map(s => [s.symbol, s.segment]))
  const by = new Map<string | null, Cents>(Object.keys(targets).map(k => [k, 0]))
  for (const r of p.rows) {
    if (r.assetType !== cls || !r.valueCents || r.valueCents <= 0) continue
    const k = seg.get(yahooSymbol(r.ticker)) ?? null
    by.set(k, (by.get(k) ?? 0) + r.valueCents)
  }
  const total = [...by.values()].reduce((s, v) => s + v, 0)
  return [...by].map(([segment, valueCents]) => {
    const targetPct = segment !== null && targets[segment] !== undefined ? targets[segment] : null
    return { segment, valueCents, pct: total > 0 ? valueCents / total : 0, targetPct, gapCents: targetPct === null ? null : Math.round((targetPct / 100) * total) - valueCents }
  }).sort((a, b) => Number(a.segment === null) - Number(b.segment === null) || b.valueCents - a.valueCents || (b.targetPct ?? 0) - (a.targetPct ?? 0))
}
