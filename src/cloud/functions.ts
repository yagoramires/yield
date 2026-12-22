import { FunctionRegion } from '@supabase/supabase-js'
import { BinanceError, type BinanceSend } from '../cripto/binance'
import { QUOTE_HOSTS } from '../quotes/yahoo'
import { toResponse, type HttpReply } from '../secrets/vault'
import { supabase } from './supabase'

// região fixa (sa-east-1): a função roda perto do banco e não numa região dos EUA, que a Binance recusa (HTTP 451)
/** `fetch` das cotações pela Edge Function `quotes` (Yahoo e Banco Central não liberam CORS). Só GET, só os hosts da lista. */
export const proxyFetch: typeof fetch = async (input, init) => {
  const u = new URL(input instanceof Request ? input.url : String(input))
  if (u.protocol !== 'https:' || !QUOTE_HOSTS.includes(u.host)) throw new TypeError(`Host fora da lista de cotações: ${u.host}`)
  const { data } = await supabase.auth.getSession()
  // o User-Agent do chamador fica: o navegador não deixa trocar, e a função manda o dela
  return fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/quotes?url=${encodeURIComponent(u.toString())}&forceFunctionRegion=${FunctionRegion.SaEast1}`, {
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }, signal: init?.signal,
  })
}

/** GET assinado na Edge Function `binance` com a chave do `owner` (a secret fica no Vault). 'rede': a Binance ou a função não responderam. */
export const binanceSend = (owner: string): BinanceSend => async url => {
  const u = new URL(url)
  const { data, error } = await supabase.functions.invoke('binance', { body: { owner, path: u.pathname + u.search }, region: FunctionRegion.SaEast1 })
  if (!error) return toResponse(data as HttpReply)
  const res: unknown = error.context
  if (!(res instanceof Response)) throw new BinanceError('Sem conexão com a Binance', 'rede')
  const msg = ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error
  throw msg === 'rede' ? new BinanceError('Sem conexão com a Binance', 'rede') : new BinanceError(typeof msg === 'string' ? msg : error.message, 'chave')
}

export type SecretKind = 'pluggy' | 'binance'

// as RPCs conferem se quem entrou age pelo dono (ele ou o gestor dele)
async function rpc<T>(fn: string, args: Record<string, string>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
export const setSecret = (owner: string, kind: SecretKind, value: string) => rpc<void>('yield_set_secret', { owner, kind, value })
export const clearSecret = (owner: string, kind: SecretKind) => rpc<void>('yield_clear_secret', { owner, kind })
export const hasSecret = (owner: string, kind: SecretKind) => rpc<boolean>('yield_has_secret', { owner, kind })
