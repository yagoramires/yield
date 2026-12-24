import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { useEffect, useState } from 'react'
import type { Cents, Month } from '../../domain/types'
import { fetchMonthlyCloses } from '../../quotes/historico'

// shortcut: fechamentos guardados só em memória, por sessão; guardar no banco se abrir o painel ficar lento.
const cache = new Map<string, Promise<Map<Month, Cents>>>()

/** Fechamentos mensais do último ano de um símbolo do Yahoo (null enquanto baixa ou se falhar). */
export function useCloses(symbol: string | null): Map<Month, Cents> | null {
  const [state, setState] = useState<{ symbol: string; closes: Map<Month, Cents> } | null>(null)
  useEffect(() => {
    if (!symbol) return
    let alive = true
    if (!cache.has(symbol)) {
      const p = fetchMonthlyCloses(symbol, tauriFetch as typeof fetch, '1y')
      cache.set(symbol, p)
      p.catch(() => cache.delete(symbol)) // falhou: tenta de novo na próxima abertura
    }
    cache.get(symbol)!.then(closes => alive && setState({ symbol, closes }), () => {})
    return () => { alive = false }
  }, [symbol])
  return state && state.symbol === symbol ? state.closes : null
}
