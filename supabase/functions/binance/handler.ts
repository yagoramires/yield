// GET assinado da Binance com a chave do dono (no Vault): o navegador manda o caminho com a consulta e recebe a resposta; a secret não sai daqui.
import { BINANCE_BASE, binanceRequest } from '../../../src/cripto/binance.ts'
import { bearer, CORS, fail, guard, reply, UUID } from '../_shared/http.ts'

const READ_ONLY = 'Chamada não permitida: o yield só lê dados da Binance'

export async function hmacHex(secret: string, msg: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))].map(b => b.toString(16).padStart(2, '0')).join('')
}

export interface Deps {
  /** null: JWT inválido; senão, se quem chamou pode agir pelo dono. */
  canAccess(jwt: string, owner: string): Promise<boolean | null>
  /** O valor guardado no Vault (`{ apiKey, secret }` em JSON) ou null. */
  secret(owner: string): Promise<string | null>
  fetch: typeof fetch
}

export function binanceHandler(d: Deps) {
  return guard(async req => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
    if (req.method !== 'POST') return fail(405, 'só POST')

    let body: { owner?: unknown; path?: unknown }
    try { body = await req.json() } catch { return fail(400, 'corpo inválido') }
    const { owner, path } = body
    if (typeof owner !== 'string' || !UUID.test(owner) || typeof path !== 'string') return fail(400, 'corpo inválido')

    // o segredo só é lido depois de conferir que quem chamou age pelo dono dele
    const access = await d.canAccess(bearer(req), owner)
    if (access === null) return fail(401, 'sessão inválida')
    if (!access) return fail(403, 'sem acesso')

    // a mesma porta do app (só as leituras da lista) e, como no Rust, consulta só com caracteres simples: senão a assinatura vira um oráculo
    let u: URL
    try { u = binanceRequest('GET', path) } catch { return fail(400, READ_ONLY) }
    const query = u.search.slice(1)
    if (u.hash || !/^[A-Za-z0-9=&_.-]*$/.test(query) || query.includes('signature=')) return fail(400, READ_ONLY)

    const raw = await d.secret(owner)
    if (!raw) return fail(400, 'Sem chave da Binance: configure em Configurações › Contas conectadas.')
    let creds: { apiKey?: unknown; secret?: unknown }
    // a mensagem do JSON.parse cita o texto: não pode ir na resposta
    try { creds = JSON.parse(raw) } catch { creds = {} }
    if (typeof creds.apiKey !== 'string' || typeof creds.secret !== 'string') return fail(500, 'Chave da Binance ilegível: salve de novo.')

    let res: Response
    try {
      res = await d.fetch(`${BINANCE_BASE}${u.pathname}?${query}&signature=${await hmacHex(creds.secret, query)}`, { headers: { 'X-MBX-APIKEY': creds.apiKey }, signal: AbortSignal.timeout(30_000) })
    } catch { return fail(502, 'rede') }
    return reply(200, JSON.stringify({ status: res.status, body: await res.text(), retryAfter: res.headers.get('Retry-After') }))
  })
}
