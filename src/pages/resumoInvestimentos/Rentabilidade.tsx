import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { useEffect, useState } from 'react'
import { normalizeTicker } from '../../domain/ledger'
import { addMonths } from '../../domain/money'
import type { Cents, CorporateEvent, Month, Trade } from '../../domain/types'
import { fetchCdi, fetchMonthlyCloses } from '../../quotes/historico'
import { yahooSymbol } from '../../domain/ledger'
import { errText } from '../../domain/text'

export type Hist = { closes: Map<string, Map<Month, Cents>>; ibov: Map<Month, Cents>; cdi: Map<Month, number>; missing: string[] }

// shortcut: histórico baixado uma vez por sessão e guardado só em memória; guardar no banco se a abertura ficar lenta.
const cache = new Map<string, Promise<Hist>>()

export function loadHist(tickers: string[], from: Month, to: Month): Promise<Hist> {
  const key = `${tickers.join(',')}|${from}|${to}`
  if (!cache.has(key)) {
    const f = tauriFetch as typeof fetch
    const p = (async () => {
      const [cdi, ibov, ...each] = await Promise.allSettled([fetchCdi(from, to, f), fetchMonthlyCloses('^BVSP', f), ...tickers.map(t => fetchMonthlyCloses(yahooSymbol(t), f))])
      const closes = new Map<string, Map<Month, Cents>>()
      const missing: string[] = []
      each.forEach((r, i) => (r.status === 'fulfilled' && r.value.size ? closes.set(tickers[i], r.value) : missing.push(tickers[i])))
      if (cdi.status === 'rejected' && ibov.status === 'rejected' && !closes.size) throw new Error('sem conexão com o Yahoo nem com o Banco Central')
      // algo falhou (rede, limite do Yahoo): não guarda, para tentar de novo na próxima vez que a tela abrir
      if (missing.length || cdi.status === 'rejected' || ibov.status === 'rejected') cache.delete(key)
      return { closes, missing, cdi: cdi.status === 'fulfilled' ? cdi.value : new Map(), ibov: ibov.status === 'fulfilled' ? ibov.value : new Map() }
    })()
    cache.set(key, p)
    p.catch(() => cache.delete(key))
  }
  return cache.get(key)!
}

/** Tickers com histórico a baixar: os mesmos nomes do replay (PETR4F → PETR4) e o novo de cada mudança de ticker. */
export const histTickers = (trades: Trade[], events: CorporateEvent[]) =>
  [...new Set([...trades.map(t => normalizeTicker(t.ticker)), ...events.flatMap(e => (e.kind === 'mudanca_ticker' ? [normalizeTicker(e.newTicker)] : []))])].sort()

/** Fechamentos mensais, Ibovespa e CDI dos últimos 12 meses (13 pontos) para os tickers da bolsa. */
export function useHist(trades: Trade[], events: CorporateEvent[], thisMonth: Month): { hist: Hist | null; error: string | null; months: Month[] } {
  const months = Array.from({ length: 13 }, (_, i) => addMonths(thisMonth, i - 12))
  const tickers = histTickers(trades, events)
  const [hist, setHist] = useState<Hist | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    loadHist(tickers, months[0], thisMonth).then(h => alive && setHist(h), e => alive && setError(errText(e)))
    return () => { alive = false }
  }, [tickers.join(','), thisMonth]) // eslint-disable-line react-hooks/exhaustive-deps
  return { hist, error, months }
}
