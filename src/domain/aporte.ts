import type { Cents } from './types'

export interface ItemDivisao { key: string; currentCents: Cents; weight: number }

export function dividirAporte(items: ItemDivisao[], amountCents: Cents): Map<string, Cents> {
  const result = new Map<string, Cents>()
  // contas em BigInt para não perder centavo no float; peso fracionário (meta 12,5%) vira inteiro em milésimos
  const scaled = items.map(i => ({ ...i, w: BigInt(Math.max(0, Math.round(i.weight * 1000))) }))
  const weights = scaled.reduce((s, i) => s + i.w, BigInt(0))
  if (amountCents <= 0 || weights === BigInt(0)) return result

  // peso 0 conta no patrimônio, mas tem alvo 0
  const total = BigInt(items.reduce((s, i) => s + i.currentCents, amountCents))
  // falta × Σpesos: mesmas proporções, sem divisão
  const gaps = scaled
    .map(i => ({ key: i.key, gap: total * i.w - BigInt(i.currentCents) * weights }))
    .filter(g => g.gap > BigInt(0))
    .sort((a, b) => (a.gap === b.gap ? a.key.localeCompare(b.key) : a.gap > b.gap ? -1 : 1))
  const gapSum = gaps.reduce((s, g) => s + g.gap, BigInt(0))

  const shares = gaps.map(g => Number(BigInt(amountCents) * g.gap / gapSum))
  // o arredondamento deixa menos de 1 centavo por item: vai para as maiores faltas
  const rest = amountCents - shares.reduce((s, v) => s + v, 0)
  gaps.forEach((g, i) => {
    const value = shares[i] + (i < rest ? 1 : 0)
    if (value > 0) result.set(g.key, value)
  })
  return result
}
