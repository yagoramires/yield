import { replay } from './ledger'
import type { Cents, CorporateEvent, Month, Trade } from './types'

/** Último fechamento conhecido até `m` (meses 'AAAA-MM' comparados como texto). */
const upTo = (series: Map<Month, Cents> | undefined, m: Month): Cents | undefined => {
  let best: Month | undefined
  for (const k of series?.keys() ?? []) if (k <= m && (!best || k > best)) best = k
  return best ? series!.get(best) : undefined
}

/**
 * Valor de mercado da posição de bolsa no fim de cada mês: quantidade do replay × fechamento do mês.
 * Sem fechamento no mês vale o último conhecido; sem nenhum, o preço médio (mesma regra do índice de rentabilidade).
 */
export function valueByMonth(trades: Trade[], events: CorporateEvent[], closes: Map<string, Map<Month, Cents>>, months: Month[]): Cents[] {
  return months.map(m => {
    const end = `${m}-31`
    return Math.round(replay(trades.filter(t => t.tradeDate <= end), events.filter(e => e.date <= end)).positions
      .filter(p => p.qty > 0).reduce((s, p) => s + p.qty * (upTo(closes.get(p.ticker), m) ?? p.totalCostCents / p.qty), 0))
  })
}
