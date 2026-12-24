import type { Cents } from './types'

export interface ItemDivisao { key: string; currentCents: Cents; weight: number }

export function dividirAporte(items: ItemDivisao[], amountCents: Cents): Map<string, Cents> {
  const result = new Map<string, Cents>()
  const weights = items.reduce((s, i) => s + Math.max(0, i.weight), 0)
  if (amountCents <= 0 || weights === 0) return result

  // peso 0 conta no patrimônio, mas tem alvo 0
  const total = items.reduce((s, i) => s + i.currentCents, amountCents)
  const gaps = items
    .map(i => ({ key: i.key, gap: Math.max(0, total * Math.max(0, i.weight) / weights - i.currentCents) }))
    .filter(g => g.gap > 0)
    .sort((a, b) => b.gap - a.gap || a.key.localeCompare(b.key))
  const gapSum = gaps.reduce((s, g) => s + g.gap, 0)

  const shares = gaps.map(g => Math.floor(amountCents * g.gap / gapSum))
  // o arredondamento deixa menos de 1 centavo por item: vai para as maiores faltas
  const rest = amountCents - shares.reduce((s, v) => s + v, 0)
  gaps.forEach((g, i) => {
    const value = shares[i] + (i < rest ? 1 : 0)
    if (value > 0) result.set(g.key, value)
  })
  return result
}
