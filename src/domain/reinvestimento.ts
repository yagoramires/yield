import type { Cents, Dividend, ISODate, Trade } from './types.ts'

/** Parte dos proventos que a pessoa tirou da corretora para gastar. */
export interface Saque { id: string; date: ISODate; amountCents: Cents }

/**
 * Caixinha de proventos: cada provento pago entra nela e cada compra usa primeiro o que tem lá; só o resto saiu do bolso.
 * O saque tira da caixinha (o que passar dela era outro dinheiro). No mesmo dia: provento, saque, compra. Devolve o total reinvestido e os proventos recebidos até `until`.
 */
export function reinvested(trades: Trade[], dividends: Dividend[], until: ISODate, saques: Saque[] = []): { reinvestedCents: Cents; dividendsCents: Cents } {
  const events = [
    ...dividends.filter(d => d.payDate <= until).map(d => ({ date: d.payDate, order: 0, cents: d.amountCents })),
    ...saques.filter(s => s.date <= until).map(s => ({ date: s.date, order: 1, cents: -s.amountCents })),
    ...trades.filter(t => t.side === 'C' && t.tradeDate <= until).map(t => ({ date: t.tradeDate, order: 2, cents: -(t.qty * t.priceCents + t.feesCents) })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
  let pool = 0, reinvestedCents = 0, dividendsCents = 0
  for (const e of events) {
    if (e.cents > 0) { pool += e.cents; dividendsCents += e.cents; continue }
    const use = Math.min(pool, -e.cents)
    pool -= use
    if (e.order === 2) reinvestedCents += use
  }
  return { reinvestedCents: Math.round(reinvestedCents), dividendsCents }
}
