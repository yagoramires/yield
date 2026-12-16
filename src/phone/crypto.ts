// Canal fim a fim entre o celular e o computador, pelo relay (que só repassa bytes).
// Desenho igual ao do Those guys: ECDH P-256 efêmero + HKDF + AES-GCM, identidades ECDSA P-256 assinando o transcript.
const subtle = globalThis.crypto.subtle
const enc = new TextEncoder()
const dec = new TextDecoder()
const SIGN = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIG = { name: 'ECDSA', hash: 'SHA-256' } as const
const DH = { name: 'ECDH', namedCurve: 'P-256' } as const
export const VERSION = 'yield-phone-v1'
export const PAIR_MS = 120_000
const CHUNK = 262_144
const MAX_MSG = 64 * 1024 * 1024

export const b64 = (b: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const unb64 = (s: string): Uint8Array<ArrayBuffer> => {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const r = new Uint8Array(t.length)
  for (let i = 0; i < t.length; i++) r[i] = t.charCodeAt(i)
  return r
}
export const cat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const r = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { r.set(p, o); o += p.length }
  return r
}
const sha = async (...parts: Uint8Array[]) => new Uint8Array(await subtle.digest('SHA-256', cat(...parts)))
export const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))
export const json = (v: unknown) => enc.encode(JSON.stringify(v))
export const unjson = (b: Uint8Array) => JSON.parse(dec.decode(b))

export interface Identity { key: CryptoKey; pub: Uint8Array<ArrayBuffer> }

/** Chave de identidade não exportável: a privada nunca sai do WebCrypto (fica guardada no IndexedDB como CryptoKey). */
export async function newIdentity(): Promise<Identity> {
  const k = await subtle.generateKey(SIGN, false, ['sign', 'verify'])
  return { key: k.privateKey, pub: new Uint8Array(await subtle.exportKey('raw', k.publicKey)) }
}

/** Id curto de uma chave pública: 16 bytes do SHA-256, em base64url (22 caracteres). */
export const keyId = async (pub: Uint8Array) => b64((await sha(pub)).subarray(0, 16))
export const sign = async (id: Identity, ...parts: Uint8Array[]) => new Uint8Array(await subtle.sign(SIG, id.key, cat(...parts)))
export async function verify(pub: Uint8Array<ArrayBuffer>, sig: Uint8Array<ArrayBuffer>, ...parts: Uint8Array[]): Promise<boolean> {
  try { return await subtle.verify(SIG, await subtle.importKey('raw', pub, SIGN, false, ['verify']), sig, cat(...parts)) } catch { return false }
}
/** O relay só aceita o computador que assina o desafio com a chave do id. */
export const relayProof = (id: Identity, nonce: string) => sign(id, enc.encode(`yield-relay-v1:${nonce}`))

/** Os dois lados mostram o mesmo código: confere que ninguém no meio trocou as chaves. */
export async function pairCode(transcript: Uint8Array, phonePub: Uint8Array): Promise<string> {
  const h = await sha(transcript, phonePub, enc.encode('code'))
  return String(new DataView(h.buffer).getUint32(0) % 1e6).padStart(6, '0')
}

// AES-GCM com IV contador: cada direção tem a sua chave, então o mesmo IV nunca se repete com a mesma chave.
class Box {
  private n = 0n
  constructor(private key: CryptoKey) {}
  private iv() { const v = new Uint8Array(12); new DataView(v.buffer).setBigUint64(4, this.n++); return v }
  seal = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: this.iv() }, this.key, b))
  open = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: this.iv() }, this.key, b))
}

/** Mensagens JSON cifradas, quebradas em pedaços de 256 KB (o 1º byte de cada pedaço diz se é o último). */
export class Channel {
  private parts: Uint8Array[] = []
  private dead = false
  private queue: Promise<unknown> = Promise.resolve()
  constructor(private out: Box, private inn: Box) {}

  seal(v: unknown): Promise<Uint8Array<ArrayBuffer>[]> {
    const t = this.queue.then(async () => {
      const raw = json(v)
      const chunks: Uint8Array<ArrayBuffer>[] = []
      for (let i = 0; i === 0 || i < raw.length; i += CHUNK) {
        const last = i + CHUNK >= raw.length
        chunks.push(await this.out.seal(cat(new Uint8Array([last ? 1 : 0]), raw.subarray(i, i + CHUNK))))
      }
      return chunks
    })
    this.queue = t.catch(() => {})
    return t
  }

  /** `undefined` enquanto a mensagem não terminou de chegar. */
  async open(b: Uint8Array<ArrayBuffer>): Promise<unknown> {
    if (this.dead) throw new Error('canal fechado')
    let p: Uint8Array
    try { p = await this.inn.open(b) } catch { this.dead = true; throw new Error('registro inválido') }
    this.parts.push(p.subarray(1))
    if (p[0] !== 1) {
      if (this.parts.reduce((n, x) => n + x.length, 0) > MAX_MSG) { this.dead = true; throw new Error('mensagem grande demais') }
      return undefined
    }
    const all = cat(...this.parts)
    this.parts = []
    return unjson(all)
  }
}

async function keys(mine: CryptoKeyPair, theirs: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>) {
  const pub = await subtle.importKey('raw', theirs, DH, false, [])
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, mine.privateKey, 256)
  const base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  const k = (info: string) => subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  return { p2d: new Box(await k('p2d')), d2p: new Box(await k('d2p')) }
}
async function ephemeral() {
  const pair = await subtle.generateKey(DH, false, ['deriveBits'])
  return { pair, pub: new Uint8Array(await subtle.exportKey('raw', pair.publicKey)) }
}

/** Fila de mensagens do handshake, com prazo. */
export class Inbox {
  private items: Uint8Array<ArrayBuffer>[] = []
  private waiting: ((b: Uint8Array<ArrayBuffer> | null) => void) | null = null
  private closed = false
  push(b: Uint8Array<ArrayBuffer>) { if (this.waiting) { this.waiting(b); this.waiting = null } else this.items.push(b) }
  close() { this.closed = true; this.waiting?.(null); this.waiting = null }
  next(ms = 30_000): Promise<Uint8Array<ArrayBuffer>> {
    const b = this.items.shift()
    if (b) return Promise.resolve(b)
    if (this.closed) return Promise.reject(new Error('conexão fechada'))
    return new Promise((ok, fail) => {
      const t = setTimeout(() => { this.waiting = null; fail(new Error('o handshake demorou demais')) }, ms)
      this.waiting = x => { clearTimeout(t); if (x) ok(x); else fail(new Error('conexão fechada')) }
    })
  }
}

export interface Link { inbox: Inbox; send(b: Uint8Array<ArrayBuffer>): void }
export interface PairAsk { secret: string; name: string }

/** Lado do computador. `known`: celular já pareado; `pair`: pede a confirmação do usuário (com o código) para um celular novo. */
export async function desktopHandshake(link: Link, me: Identity, gate: { known(pub: Uint8Array): Promise<boolean>; pair(pub: Uint8Array, ask: PairAsk, code: string): Promise<boolean> }) {
  const h1 = unjson(await link.inbox.next())
  if (h1?.t !== 'h1' || h1.v !== VERSION || typeof h1.e !== 'string') throw new Error('hello inesperado')
  const phoneE = unb64(h1.e)
  const eph = await ephemeral()
  const transcript = await sha(enc.encode(VERSION), phoneE, eph.pub, me.pub)
  link.send(json({ t: 'h2', e: b64(eph.pub), id: b64(me.pub), sig: b64(await sign(me, enc.encode('desktop'), transcript)) }))
  const k = await keys(eph.pair, phoneE, transcript)
  const ch = new Channel(k.d2p, k.p2d)
  const h3 = await ch.open(await link.inbox.next()) as { t?: string; id?: string; sig?: string; pair?: { secret?: unknown; name?: unknown } } | undefined
  if (h3?.t !== 'h3' || typeof h3.id !== 'string' || typeof h3.sig !== 'string') throw new Error('h3 inesperado')
  const phone = unb64(h3.id)
  if (!await verify(phone, unb64(h3.sig), enc.encode('phone'), transcript, phone)) throw new Error('assinatura do celular inválida')
  const deny = async (why: string): Promise<never> => { for (const c of await ch.seal({ t: 'denied' })) link.send(c); throw new Error(why) }
  if (!await gate.known(phone)) {
    if (typeof h3.pair?.secret !== 'string') return deny('celular desconhecido')
    const ask = { secret: h3.pair.secret, name: String(h3.pair.name ?? '').slice(0, 60) }
    if (!await gate.pair(phone, ask, await pairCode(transcript, phone))) return deny('pareamento recusado')
  }
  for (const c of await ch.seal({ t: 'ok' })) link.send(c)
  return { channel: ch, phone }
}

/** Lado do celular. `device`: id do computador (vem do QR); confere que quem respondeu tem a chave desse id. */
export async function phoneHandshake(link: Link, me: Identity, device: string, pair: PairAsk | null, onCode: (code: string) => void) {
  const eph = await ephemeral()
  link.send(json({ t: 'h1', v: VERSION, e: b64(eph.pub) }))
  const h2 = unjson(await link.inbox.next())
  if (h2?.t !== 'h2' || typeof h2.e !== 'string' || typeof h2.id !== 'string' || typeof h2.sig !== 'string') throw new Error('resposta inesperada do computador')
  const deskE = unb64(h2.e), desk = unb64(h2.id)
  if (await keyId(desk) !== device) throw new Error('o computador não é o que foi pareado')
  const transcript = await sha(enc.encode(VERSION), eph.pub, deskE, desk)
  if (!await verify(desk, unb64(h2.sig), enc.encode('desktop'), transcript)) throw new Error('assinatura do computador inválida')
  const k = await keys(eph.pair, deskE, transcript)
  const ch = new Channel(k.p2d, k.d2p)
  for (const c of await ch.seal({ t: 'h3', id: b64(me.pub), sig: b64(await sign(me, enc.encode('phone'), transcript, me.pub)), ...(pair && { pair }) })) link.send(c)
  if (pair) onCode(await pairCode(transcript, me.pub))
  let r: unknown
  while ((r = await ch.open(await link.inbox.next(pair ? PAIR_MS + 5_000 : 30_000))) === undefined) { /* pedaços */ }
  if ((r as { t?: string }).t !== 'ok') throw new Error(pair ? 'Pareamento recusado no computador.' : 'Este celular não está mais pareado. Pareie de novo.')
  return ch
}

/** Bytes não passam por JSON: viram { $b: base64 } na ida e voltam a ArrayBuffer na volta. */
export function pack(v: unknown): unknown {
  if (v instanceof ArrayBuffer) return { $b: b64(new Uint8Array(v)) }
  if (ArrayBuffer.isView(v)) return { $b: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) }
  if (Array.isArray(v)) return v.map(pack)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]))
  return v
}
export function unpack(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(unpack)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.$b === 'string' && Object.keys(o).length === 1) return unb64(o.$b).buffer
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, unpack(x)]))
  }
  return v
}

// Chaves e celulares pareados no IndexedDB: guarda a CryptoKey não exportável, coisa que o localStorage não faz.
function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((ok, fail) => {
    const open = indexedDB.open('yield-phone', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const db = open.result
      const req = run(db.transaction('kv', mode).objectStore('kv'))
      req.onsuccess = () => { ok(req.result as T); db.close() }
      req.onerror = () => { fail(req.error); db.close() }
    }
  })
}
export const kvGet = <T>(k: string) => idb<T | undefined>('readonly', s => s.get(k))
export const kvSet = (k: string, v: unknown) => idb<void>('readwrite', s => s.put(v, k))

export async function identity(): Promise<Identity> {
  const saved = await kvGet<Identity>('identity')
  if (saved) return saved
  const id = await newIdentity()
  await kvSet('identity', id)
  return id
}
