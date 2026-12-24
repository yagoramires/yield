import type { ManualAsset } from '../../domain/records'
import type { Portfolio } from '../../domain/portfolio'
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
type Item = { value: Cents | null; cost: Cents | null; gain?: Cents | null; usd?: Cents | null; usdCost?: Cents | null }

/** Todas as classes da carteira (bolsa, renda fixa, exterior, cripto, dólar…), da maior para a menor. */
export function carteiraClasses(p: Portfolio): ClassSummary[] {
  const items = new Map<ClassKey, Item[]>()
  const push = (k: ClassKey, it: Item) => items.set(k, [...(items.get(k) ?? []), it])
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

/** Tipo de um título de renda fixa pelo nome: Tesouro, CDB, LCI… (sigla no começo); o resto fica em "Outros". */
export const rfGroup = (name: string) => /^tesouro/i.test(name) ? 'Tesouro' : (/^(CDB|RDB|LCI|LCA|LC|LIG|CRI|CRA|DEB\w*)\b/i.exec(name)?.[1].toUpperCase().replace(/^DEB\w*/, 'Debêntures') ?? 'Outros')

export interface RfGroupItem<T> { group: string; valueCents: Cents | null; gainCents: Cents | null; node: T }
const rfRank = (g: string) => (g === 'ETF' ? 0 : g === 'Tesouro' ? 1 : g === 'Outros' ? 3 : 2)
/** Segmento (FIIs, ações, exterior): maiores primeiro, "Sem segmento" por último. */
export const NO_SEGMENT = 'Sem segmento'
export const bySegment = (g: string) => (g === NO_SEGMENT ? 1 : 0)
/** Agrupa e soma valor e resultado do que tem valor. Ordem: `rank` (padrão da renda fixa: ETF, Tesouro, siglas, Outros); `byValue`, dentro do mesmo rank, o maior grupo primeiro. */
export function groupRf<T>(items: RfGroupItem<T>[], rank: (g: string) => number = rfRank, byValue = false) {
  const groups = new Map<string, { label: string; valueCents: Cents; gainCents: Cents | null; costCents: Cents; nodes: T[] }>()
  for (const it of [...items].sort((a, b) => rank(a.group) - rank(b.group))) {
    const g = groups.get(it.group) ?? { label: it.group, valueCents: 0, gainCents: null, costCents: 0, nodes: [] }
    g.valueCents += it.valueCents ?? 0
    if (it.valueCents !== null && it.gainCents !== null) { g.gainCents = (g.gainCents ?? 0) + it.gainCents; g.costCents += it.valueCents - it.gainCents }
    g.nodes.push(it.node)
    groups.set(it.group, g)
  }
  const list = [...groups.values()]
  if (byValue) list.sort((a, b) => rank(a.label) - rank(b.label) || b.valueCents - a.valueCents)
  return list.map(({ costCents, ...g }) => ({ ...g, gainPct: g.gainCents !== null && costCents > 0 ? g.gainCents / costCents : null }))
}
