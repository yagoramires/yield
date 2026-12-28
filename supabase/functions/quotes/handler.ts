// Proxy de leitura das cotações para o navegador (Yahoo e Banco Central não liberam CORS). Só quem entrou, só os hosts da lista.
import { QUOTE_HOSTS, QUOTE_TIMEOUT_MS, REFRESH_MS, UA } from '../../../src/quotes/yahoo.ts'
import { bearer, CORS, fail, guard } from '../_shared/http.ts'

type Hit = { at: number; body: string; type: string }
const MAX = 500 // URLs no cache: o isolate não cresce sem limite

export function quotesHandler(d: { signedIn(jwt: string): Promise<boolean>; fetch: typeof fetch; now?: () => number }) {
  const now = d.now ?? Date.now
  // shortcut: cache em memória do isolate, perdido quando ele recicla; mesmo intervalo do refresh do app
  const cache = new Map<string, Hit>()
  return guard(async req => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
    if (req.method !== 'GET') return fail(405, 'só GET')
    if (!(await d.signedIn(bearer(req)))) return fail(401, 'sessão inválida')

    let u: URL
    try { u = new URL(new URL(req.url).searchParams.get('url') ?? '') } catch { return fail(403, 'host fora da lista') }
    if (u.protocol !== 'https:' || !QUOTE_HOSTS.includes(u.host)) return fail(403, 'host fora da lista')
    const url = u.toString()

    const t = now()
    let hit = cache.get(url)
    if (!hit || t - hit.at >= REFRESH_MS) {
      let res: Response
      try { res = await d.fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(QUOTE_TIMEOUT_MS) }) } catch { return fail(502, 'rede') }
      // o fetch segue redirecionamentos: o destino final também tem que estar na lista
      if (res.url && !QUOTE_HOSTS.includes(new URL(res.url).host)) { await res.body?.cancel(); return fail(403, 'host fora da lista') }
      const fresh = { at: t, body: await res.text(), type: res.headers.get('content-type') ?? 'application/json' }
      // erro (429, 404) não fica: a próxima tentativa vai de novo à fonte
      if (!res.ok) return new Response(fresh.body, { status: res.status, headers: { ...CORS, 'content-type': fresh.type } })
      for (const [k, v] of cache) if (t - v.at >= REFRESH_MS) cache.delete(k)
      // ordem de inserção do Map: a primeira chave é a mais antiga
      if (cache.size >= MAX) cache.delete(cache.keys().next().value!)
      cache.set(url, hit = fresh)
    }
    return new Response(hit.body, { headers: { ...CORS, 'content-type': hit.type } })
  })
}
