import type { ManualAsset } from '../../domain/records'
import type { CryptoRow, ManualRow, Portfolio, PortfolioRow } from '../../domain/portfolio'
import type { RfHolding } from '../../domain/rendaFixa'
import type { AssetType, Cents } from '../../domain/types'

export type ClassKey = AssetType | ManualAsset['assetClass']
export interface ClassSummary {
  key: ClassKey; label: string; valueCents: Cents; pct: number
  gainCents: Cents | null; costCents: Cents | null /* base do resultado */; gainPct: number | null; usdGain: boolean /* exterior: % sobre o aportado em US$ */
  count: number; missingQuotes: number
}

const LABEL: Record<string, string> = { Ação: 'Ações', FII: 'FIIs', ETF: 'ETFs', BDR: 'BDRs', renda_fixa: 'Renda fixa', exterior: 'Exterior', cripto: 'Cripto', dolar: 'Dólar', outro: 'Outros' }
export const BOLSA: ClassKey[] = ['Ação', 'FII', 'ETF', 'BDR']
export const classTitle = (k: string) => LABEL[k] ?? k

// gain: o título de renda fixa traz o próprio (inclui juros e resgates); nos outros é valor − custo
type Part = { value: Cents | null; cost: Cents | null; gain?: Cents | null; usd?: Cents | null; usdCost?: Cents | null }

/** Todas as classes da carteira (bolsa, renda fixa, exterior, cripto, dólar…), da maior para a menor. */
export function carteiraClasses(p: Portfolio): ClassSummary[] {
  const items = new Map<ClassKey, Part[]>()
  const push = (k: ClassKey, it: Part) => items.set(k, [...(items.get(k) ?? []), it])
  // ETF de renda fixa mora na classe Renda fixa
  for (const r of p.rows) push(r.assetType === 'ETF RF' ? 'renda_fixa' : r.assetType ?? 'outro', { value: r.valueCents, cost: r.valueCents === null ? null : r.costCents })
  for (const h of p.rf) if (!h.closed) push('renda_fixa', { value: h.valueCents, cost: h.gainCents === null ? null : h.investedCents, gain: h.gainCents })
  for (const c of p.crypto) push('cripto', { value: c.valueCents, cost: c.costCents })
  for (const m of p.manual) push(m.assetClass, { value: m.valueCents, cost: m.costCents, usd: m.usdCents, usdCost: m.usdCostCents })

  return [...items].map(([key, list]) => {
    const valueCents = list.reduce((s, i) => s + (i.value ?? 0), 0)
    const known = list.filter(i => i.value !== null && i.cost !== null)
    const gainCents = !known.length ? null : known.reduce((s, i) => s + (i.gain ?? i.value! - i.cost!), 0)
    const base = known.reduce((s, i) => s + i.cost!, 0)
    const usd = list.filter(i => i.usd != null && i.usdCost != null)
    const usdBase = usd.reduce((s, i) => s + i.usdCost!, 0)
    const gainPct = key === 'exterior' ? (usdBase ? usd.reduce((s, i) => s + i.usd! - i.usdCost!, 0) / usdBase : null) : gainCents === null || !base ? null : gainCents / base
    return {
      key, label: classTitle(key), valueCents, pct: p.totalValueCents > 0 ? valueCents / p.totalValueCents : 0,
      gainCents, costCents: gainCents === null ? null : base, gainPct, usdGain: key === 'exterior', count: list.length, missingQuotes: list.filter(i => i.value === null).length,
    }
  }).sort((a, b) => b.valueCents - a.valueCents)
}

/** Classe a abrir: a pedida (se tiver itens); 'bolsa' = a maior da bolsa; senão a maior. */
export function pickClass(list: ClassSummary[], wanted: string | null): ClassKey | null {
  if (wanted === 'bolsa') return list.find(c => BOLSA.includes(c.key))?.key ?? list[0]?.key ?? null
  return list.find(c => c.key === wanted)?.key ?? list[0]?.key ?? null
}

// cor de cada classe nos tokens do tema (bolinha da lista, barra do Resumo)
const CLASS_VAR: Record<string, string> = {
  Ação: 'var(--chart-2)', FII: 'var(--chart-1)', ETF: 'var(--chart-5)', BDR: 'var(--chart-3)', 'ETF RF': 'var(--pos)', renda_fixa: 'var(--pos)',
  cripto: 'var(--chart-4)', exterior: 'var(--s-duvida)', dolar: 'var(--sav)', outro: 'var(--muted-foreground)',
}
export const classVar = (k: string) => CLASS_VAR[k] ?? CLASS_VAR.outro

interface ItemBase { id: string; cls: ClassKey; name: string; valueCents: Cents | null; gainCents: Cents | null; gainPct: number | null; usd: boolean /* resultado em US$ */; closed: boolean }
export type Item = ItemBase & (
  | { kind: 'bolsa'; row: PortfolioRow }
  | { kind: 'rf'; h: RfHolding }
  | { kind: 'cripto'; c: CryptoRow }
  | { kind: 'manual'; a: ManualAsset; m: ManualRow | undefined }
)

/** Cada ativo da carteira numa forma só, para a lista por classe e o painel. `assets` = manuais + os do banco. */
export function carteiraItems(p: Portfolio, assets: ManualAsset[]): Item[] {
  const ratio = (g: Cents | null, base: Cents | null | undefined) => (g === null || !base ? null : g / base)
  return [
    ...p.rows.map((row): Item => ({ kind: 'bolsa', row, id: `b:${row.ticker}`, cls: row.assetType === 'ETF RF' ? 'renda_fixa' : row.assetType ?? 'outro', name: row.ticker, valueCents: row.valueCents, gainCents: row.varCents, gainPct: row.varPct, usd: false, closed: false })),
    ...p.rf.map((h): Item => ({ kind: 'rf', h, id: `rf:${h.key}`, cls: 'renda_fixa', name: h.name, valueCents: h.closed ? null : h.valueCents, gainCents: h.gainCents, gainPct: h.gainPct, usd: false, closed: h.closed })),
    ...p.crypto.map((c): Item => {
      const g = c.valueCents !== null && c.costCents !== null ? c.valueCents - c.costCents : null
      return { kind: 'cripto', c, id: `c:${c.asset}`, cls: 'cripto', name: c.asset, valueCents: c.valueCents, gainCents: g, gainPct: ratio(g, c.costCents), usd: false, closed: false }
    }),
    ...assets.map((a): Item => {
      const m = p.manual.find(x => x.id === a.id)
      const usdG = m?.usdCents != null && m.usdCostCents ? m.usdCents - m.usdCostCents : null
      const g = usdG ?? (m?.valueCents != null && m.costCents !== null ? m.valueCents - m.costCents : null)
      return { kind: 'manual', a, m, id: `m:${a.id}`, cls: a.assetClass, name: a.name, valueCents: m?.valueCents ?? null, gainCents: g, gainPct: usdG !== null ? ratio(usdG, m!.usdCostCents) : ratio(g, m?.costCents), usd: usdG !== null, closed: false }
    }),
  ]
}

/**
 * Ativos manuais que podem estar contados duas vezes: o mesmo dinheiro agora vem da B3, do banco ou da Binance.
 * Devolve id do ativo → de onde o dinheiro já vem.
 */
export function duplicates(p: Portfolio, manual: ManualAsset[], bank: ManualAsset[]): Map<string, string> {
  const bankOf = (k: string) => bank.some(b => b.assetClass === k)
  const openRf = p.rf.some(h => !h.closed)
  const from: Partial<Record<ManualAsset['assetClass'], string | false>> = {
    renda_fixa: (openRf || bankOf('renda_fixa')) && (openRf ? 'da B3 ou do banco' : 'do banco'),
    outro: bankOf('outro') && 'do banco',
    cripto: p.crypto.length > 0 && 'da Binance',
  }
  return new Map(manual.flatMap(a => (from[a.assetClass] ? [[a.id, from[a.assetClass] as string]] : [])))
}

/** Busca sem acento e sem caixa. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
