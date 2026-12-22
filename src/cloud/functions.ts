import { FunctionRegion } from '@supabase/supabase-js'
import { BinanceError, type BinanceSend } from '../cripto/binance'
import type { SyncResult } from '../openfinance/sync'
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

/** Chama a Edge Function `fn`; erro dela (sem acesso, credencial recusada) vira Error com a mensagem que ela mandou. */
async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body, region: FunctionRegion.SaEast1 })
  if (!error) return data as T
  const res: unknown = error.context
  const msg = res instanceof Response ? ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error : null
  throw new Error(typeof msg === 'string' ? msg : 'Sem conexão com o servidor')
}
/** Sync da Pluggy do `owner` no servidor; `refresh`: a Pluggy relê os bancos antes. */
export const pluggySync = async (owner: string, refresh: boolean) => (await invoke<SyncResult[]>('pluggy-sync', { owner, refresh }))[0]
/** Só o /auth com as credenciais salvas: lança com o motivo se a Pluggy recusar. */
export const pluggyTest = (owner: string) => invoke<{ ok: true }>('pluggy-sync', { owner, test: true })

/** Gestor convida a pessoa pelo e-mail: cria a conta dela (se não existe) e o vínculo pendente. */
export const invite = (email: string, name: string) => invoke<{ user_id: string }>('invite', { email, name })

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

/** Apaga a conta de quem está logado (a função só olha o JWT); depois o chamador sai. */
export const deleteAccount = () => invoke<Record<string, never>>('delete-account', {})
