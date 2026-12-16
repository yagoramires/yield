// Relay do acesso pelo celular (Bun, sem dependências). Só repassa bytes cifrados entre o Yield do computador e o celular;
// também serve a página do celular (o build do frontend, em ../dist ou $YIELD_DIST).
//   computador: wss://relay/d        → desafio, prova a posse da chave do id, recebe "open"/"close" e quadros [sid de 8 bytes][dados]
//   celular:    wss://relay/p/<id>   → quadros binários repassados ao computador desse id
import { join, normalize } from 'node:path'

const PORT = Number(process.env.PORT ?? 8787)
const DIST = process.env.YIELD_DIST ?? join(import.meta.dir, '..', 'dist')
const MAX_PHONES = 16

type Desk = { role: 'd'; nonce: string; id?: string; phones: Map<string, Sock> }
type Phone = { role: 'p'; id: string; sid: string }
type Sock = import('bun').ServerWebSocket<Desk | Phone>

const desks = new Map<string, Sock>()
const enc = new TextEncoder(), dec = new TextDecoder()
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url')
const unb64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'))
const randomId = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n))).slice(0, n)
const keyId = async (pub: Uint8Array) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', pub)).subarray(0, 16))

async function proves(pub: Uint8Array, sig: Uint8Array, nonce: string) {
  try {
    const k = await crypto.subtle.importKey('raw', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, sig, enc.encode(`yield-relay-v1:${nonce}`))
  } catch { return false }
}

const headers = (host: string) => ({
  'Content-Security-Policy': `default-src 'self'; connect-src 'self' wss://${host} ws://${host}; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
})

async function page(path: string, host: string) {
  const rel = normalize(decodeURIComponent(path)).replace(/^(\.\.(\/|$))+/, '')
  let file = Bun.file(join(DIST, rel))
  // rotas do app e pastas caem no index.html
  if (rel.endsWith('/') || !(await file.exists())) file = Bun.file(join(DIST, 'index.html'))
  if (!(await file.exists())) return new Response('Rode `pnpm build` antes: o relay serve a pasta dist/.', { status: 500 })
  return new Response(file, { headers: { ...headers(host), 'Cache-Control': file.name?.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600' } })
}

Bun.serve<Desk | Phone, never>({
  port: PORT,
  async fetch(req, server) {
    const url = new URL(req.url)
    const host = req.headers.get('host') ?? url.host
    if (url.pathname === '/d' && server.upgrade(req, { data: { role: 'd', nonce: randomId(24), phones: new Map() } })) return
    const m = url.pathname.match(/^\/p\/([\w-]{22})$/)
    if (m && server.upgrade(req, { data: { role: 'p', id: m[1], sid: randomId(8) } })) return
    if (url.pathname === '/health') return new Response('ok')
    return page(url.pathname, host)
  },
  websocket: {
    maxPayloadLength: 1024 * 1024,
    idleTimeout: 120,
    open(ws) {
      const d = ws.data
      if (d.role === 'd') return void ws.send(JSON.stringify({ t: 'challenge', nonce: d.nonce }))
      const desk = desks.get(d.id)
      if (!desk || (desk.data as Desk).phones.size >= MAX_PHONES) return ws.close(4404, 'computador fora do ar')
      ;(desk.data as Desk).phones.set(d.sid, ws)
      desk.send(JSON.stringify({ t: 'open', sid: d.sid }))
    },
    async message(ws, msg) {
      const d = ws.data
      if (d.role === 'p') {
        if (typeof msg === 'string') return // ping
        const desk = desks.get(d.id)
        if (!desk) return ws.close(4404, 'computador fora do ar')
        const f = new Uint8Array(8 + msg.length)
        f.set(enc.encode(d.sid)); f.set(msg, 8)
        return void desk.send(f)
      }
      if (typeof msg !== 'string') {
        if (!d.id) return ws.close(4401, 'sem hello')
        const phone = d.phones.get(dec.decode(msg.subarray(0, 8)))
        return void phone?.send(msg.subarray(8))
      }
      let m: { t?: string; pub?: string; sig?: string; sid?: string }
      try { m = JSON.parse(msg) } catch { return }
      if (m.t === 'hello' && !d.id && m.pub && m.sig) {
        const pub = unb64(m.pub)
        if (!await proves(pub, unb64(m.sig), d.nonce)) return ws.close(4401, 'assinatura inválida')
        d.id = await keyId(pub)
        // o mesmo computador reconectando substitui a conexão antiga
        const old = desks.get(d.id)
        desks.set(d.id, ws)
        old?.close(4409, 'substituído')
        ws.send(JSON.stringify({ t: 'ready' }))
      } else if (m.t === 'close' && m.sid) {
        const phone = d.phones.get(m.sid)
        d.phones.delete(m.sid)
        phone?.close(1000, 'fechado pelo computador')
      }
    },
    close(ws) {
      const d = ws.data
      if (d.role === 'p') {
        const desk = desks.get(d.id)
        if (desk && (desk.data as Desk).phones.delete(d.sid)) desk.send(JSON.stringify({ t: 'close', sid: d.sid }))
        return
      }
      if (d.id && desks.get(d.id) === ws) desks.delete(d.id)
      for (const p of d.phones.values()) p.close(4404, 'computador saiu')
    },
  },
})
console.log(`relay do Yield em http://localhost:${PORT} (servindo ${DIST})`)
