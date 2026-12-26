import { addMonths, formatCents, monthOf } from '../../domain/money'
import { normalizeTicker, replay, yahooSymbol } from '../../domain/ledger'
import type { Portfolio } from '../../domain/portfolio'
import type { AssetType, Cents, CorporateEvent, Dividend, DividendKind, ISODate, Month, Trade } from '../../domain/types'
import { BOLSA, carteiraClasses } from '../carteira/build'
import { SERIES, TINT } from '../../ui/palette'
import type { AssetSegment, Dataset } from '../../db/repo'
import { rfAppliedByMonth, rfJuros, rfLiquidoByMonth } from '../../domain/rendaFixa'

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

/** Compras menos vendas (pelo valor vendido, já com as taxas), acumulado no fim de cada mês. A venda sem a compra no histórico fica de fora. */
export function liquidoByMonth(trades: Trade[], events: CorporateEvent[], lastMonth: Month, n: number): { month: Month; cents: Cents }[] {
  const fluxos = [
    ...trades.filter(t => t.side === 'C').map(t => ({ month: monthOf(t.tradeDate), cents: t.qty * t.priceCents + t.feesCents })),
    ...replay(trades, events).sales.map(s => ({ month: monthOf(s.tradeDate), cents: -s.netCents })),
  ]
  return lastN(lastMonth, n).map(month => ({ month, cents: fluxos.reduce((s, f) => s + (f.month <= month ? f.cents : 0), 0) }))
}

/** Investido (compras menos vendas) e resultado da carteira inteira: patrimônio − investido = resultado. O lucro já vendido conta; proventos e juros pagos, não. */
export function investidoEResultado(p: Portfolio, d: Pick<Dataset, 'trades' | 'events' | 'rfMoves'>, month: Month): { investidoCents: Cents; resultadoCents: Cents } {
  const realizado = investedByMonth(d.trades, d.events, month, 1)[0].cents - liquidoByMonth(d.trades, d.events, month, 1)[0].cents
    + rfAppliedByMonth(d.rfMoves, month, 1)[0].cents - rfLiquidoByMonth(d.rfMoves, month, 1)[0].cents
  return { investidoCents: p.totalCostCents - realizado, resultadoCents: p.rows.reduce((s, r) => s + (r.varCents ?? 0), 0) + p.otherGainCents + realizado }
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

/** Valor mês a mês: a bolsa pelos fechamentos, a renda fixa e o exterior pelo que está aplicado. */
export const valorPorMes = (s: { rfAplicado: Cents[]; exterior: Cents[] }, bolsa: Cents[]): Cents[] => bolsa.map((c, i) => c + s.rfAplicado[i] + s.exterior[i])

/** Investido (compras menos vendas), acumulado mês a mês: bolsa + renda fixa (com os ETFs de RF) + exterior com data. `rfAplicado`: o que ainda está na renda fixa, pelo custo. */
export function serieAportes(d: Pick<Dataset, 'trades' | 'events' | 'rfMoves'> & { exterior: Compra[] }, lastMonth: Month, n: number): { bolsa: Cents[]; rf: Cents[]; rfAplicado: Cents[]; exterior: Cents[]; total: Cents[] } {
  const semRf = d.trades.filter(t => t.assetType !== 'ETF RF'), etfRf = d.trades.filter(t => t.assetType === 'ETF RF')
  const soma = (a: { cents: Cents }[], b: { cents: Cents }[]) => a.map((m, i) => m.cents + b[i].cents)
  const bolsa = liquidoByMonth(semRf, d.events, lastMonth, n).map(m => m.cents)
  const rf = soma(rfLiquidoByMonth(d.rfMoves, lastMonth, n), liquidoByMonth(etfRf, d.events, lastMonth, n))
  const rfAplicado = soma(rfAppliedByMonth(d.rfMoves, lastMonth, n), investedByMonth(etfRf, d.events, lastMonth, n))
  const exterior = lastN(lastMonth, n).map(m => d.exterior.reduce((s, c) => s + (c.date.slice(0, 7) <= m ? c.cents : 0), 0))
  return { bolsa, rf, rfAplicado, exterior, total: bolsa.map((c, i) => c + rf[i] + exterior[i]) }
}

/** Proventos da bolsa e juros da renda fixa já pagos até `today`, acumulados desde o início, no fim de cada mês. */
export function recebidoByMonth(dividends: Dividend[], rfMoves: Dataset['rfMoves'], today: ISODate, n: number): Cents[] {
  const pagos = [...dividends.map(d => ({ date: d.payDate, cents: d.amountCents })), ...rfJuros(rfMoves).map(j => ({ date: j.date, cents: j.valueCents }))].filter(p => p.date <= today)
  return lastN(monthOf(today), n).map(month => pagos.reduce((s, p) => s + (monthOf(p.date) <= month ? p.cents : 0), 0))
}

/** Só as compras, os eventos e os proventos de um tipo de ativo; quem trocou de ticker leva junto o novo. */
export function soDoTipo(d: Pick<Dataset, 'trades' | 'events' | 'dividends'>, tipo: AssetType): Pick<Dataset, 'trades' | 'events' | 'dividends'> {
  const tickers = new Set(d.trades.filter(t => t.assetType === tipo).map(t => normalizeTicker(t.ticker)))
  for (const e of [...d.events].sort((a, b) => a.date.localeCompare(b.date))) if (e.kind === 'mudanca_ticker' && tickers.has(normalizeTicker(e.ticker))) tickers.add(normalizeTicker(e.newTicker))
  const tem = (x: { ticker: string }) => tickers.has(normalizeTicker(x.ticker))
  return { trades: d.trades.filter(tem), events: d.events.filter(tem), dividends: d.dividends.filter(tem) }
}

/** Ganho que só se conhece hoje (renda fixa, exterior), acumulado mês a mês na proporção do que estava aplicado; termina no ganho de hoje. */
export function distribuirGanho(ganhoCents: Cents, aplicado: Cents[]): Cents[] {
  const total = aplicado.reduce((s, v) => s + v, 0)
  let acumulado = 0
  return aplicado.map((v, i) => { acumulado += v; return i === aplicado.length - 1 ? ganhoCents : total > 0 ? Math.round((ganhoCents * acumulado) / total) : 0 })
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

/** Compras menos vendas de cada mês (negativo: vendeu mais do que comprou): a variação da série do investido, então a soma fecha com ela.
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
