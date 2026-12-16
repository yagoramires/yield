import { invoke } from '@tauri-apps/api/core'
import { activeProfileId, switchTo } from '../profiles/active'
import { loadProfiles } from '../profiles/store'
import { remoteChanged, setBroadcast } from './changes'
import { b64, desktopHandshake, identity, Inbox, keyId, kvGet, kvSet, pack, PAIR_MS, random, relayProof, unpack, type Channel, type Identity } from './crypto'

// Acesso pelo celular, lado do computador: conecta no relay, aceita celulares pareados e responde às chamadas deles.
export interface Device { id: string; name: string; pub: string; added: number; seen?: number }
export type Status = 'off' | 'connecting' | 'online' | 'offline' | 'error'
export interface PhoneState {
  on: boolean
  relay: string
  status: Status
  error?: string
  link?: { url: string; until: number }
  pending?: { name: string; code: string }
  devices: (Device & { live: boolean })[]
}

const PREFS = 'yield.celular'
const HEARTBEAT = 20_000
export const validRelay = (s: string) => /^(https:\/\/[^\s/#?@]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)\/?$/.test(s)
const wsUrl = (relay: string) => relay.replace(/\/$/, '').replace(/^http/, 'ws') + '/d'

// O que um celular pareado pode chamar. Fica de fora o que mexe no PIN, backup, arquivos de perfil e IA.
// Contas: as credenciais só entram no cofre (nenhum comando as devolve); `pluggy_auth` entrega a apiKey de 2 h e `binance_get` assina no Rust.
const ALLOWED = new Set([
  'db_load', 'db_select', 'db_execute',
  'profiles_read', 'pin_supported', 'profiles_locks', 'profile_unlocked', 'profile_unlock',
  'vault_status', 'vault_set_pluggy', 'vault_set_binance', 'vault_clear', 'pluggy_auth', 'binance_get',
  'plugin:http|fetch', 'plugin:http|fetch_send', 'plugin:http|fetch_read_body', 'plugin:http|fetch_cancel', 'plugin:http|fetch_cancel_body',
  'plugin:app|version',
])

/** Responde uma chamada do celular. Exportada para o teste. */
export async function answer(cmd: string, args: Record<string, unknown> | undefined): Promise<unknown> {
  if (cmd === 'remote:profile') return activeProfileId()
  // o celular segue o perfil aberto no computador: trocar de perfil daqui mudaria o banco da janela do computador
  if (cmd === 'profile_activate') {
    // o mesmo perfil da janela do computador passa (com PIN, é o desbloqueio pelo celular que abre o banco dele)
    if (args?.id === activeProfileId()) return invoke(cmd, args)
    throw new Error('O celular usa o perfil aberto no computador.')
  }
  // trocar de perfil pelo celular troca o computador junto: um perfil aberto de cada vez, como o Rust guarda
  if (cmd === 'remote:switch') {
    const id = args?.id
    if (typeof id !== 'string' || !(await loadProfiles()).profiles.some(p => p.id === id)) throw new Error('Perfil desconhecido.')
    setTimeout(() => void switchTo(id), 300) // a resposta sai antes de a janela recarregar
    return null
  }
  if (!ALLOWED.has(cmd)) throw new Error(`${cmd}: não disponível pelo celular`)
  return invoke(cmd, args)
}

interface Session { sid: string; inbox: Inbox; ch?: Channel; phone?: string; q: Promise<unknown> }

let on = false, relay = '', status: Status = 'off', error: string | undefined
let me: Identity | null = null, deviceId = ''
let ws: WebSocket | null = null, retry = 0, retryTimer: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined
let invite: { secret: string; until: number } | null = null
let pending: { name: string; code: string; answer(ok: boolean): void } | null = null
let devices: Device[] = []
const sessions = new Map<string, Session>()
const listeners = new Set<() => void>()
let snapshot: PhoneState = { on, relay, status, devices: [] }

function changed() {
  const live = new Set([...sessions.values()].flatMap(s => s.ch && s.phone ? [s.phone] : []))
  snapshot = {
    on, relay, status, ...(error && { error }),
    ...(invite && invite.until > Date.now() && deviceId && { link: { url: `${relay.replace(/\/$/, '')}/#${deviceId}.${invite.secret}`, until: invite.until } }),
    ...(pending && { pending: { name: pending.name, code: pending.code } }),
    devices: devices.map(d => ({ ...d, live: live.has(d.id) })),
  }
  listeners.forEach(f => f())
}
const set = (s: Status, e?: string) => { status = s; error = e; changed() }
const saveDevices = async (next: Device[]) => { devices = next; await kvSet('devices', next); changed() }

export const phoneState = () => snapshot
export function subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }

function connect() {
  clearTimeout(retryTimer)
  if (!on) return
  if (!validRelay(relay)) return set('error', 'Coloque o endereço do relay (https://…).')
  set('connecting')
  const sock = ws = new WebSocket(wsUrl(relay))
  sock.binaryType = 'arraybuffer'
  let last = Date.now()
  clearInterval(beat)
  beat = setInterval(() => {
    if (sock !== ws) return clearInterval(beat)
    if (Date.now() - last > HEARTBEAT * 2.5) return sock.close()
    if (sock.readyState === WebSocket.OPEN) sock.send(JSON.stringify({ t: 'ping' }))
  }, HEARTBEAT)
  sock.onmessage = e => {
    if (sock !== ws) return
    last = Date.now()
    if (typeof e.data === 'string') return void control(sock, e.data)
    const b = new Uint8Array(e.data as ArrayBuffer)
    const s = sessions.get(new TextDecoder().decode(b.subarray(0, 8)))
    if (s) incoming(s, b.slice(8))
  }
  sock.onclose = () => {
    if (sock !== ws) return
    ws = null
    clearInterval(beat)
    for (const s of sessions.values()) s.inbox.close()
    sessions.clear()
    if (!on) return
    set('offline', status === 'connecting' ? 'Não consegui falar com o relay.' : undefined)
    retryTimer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++))
  }
}

async function control(sock: WebSocket, text: string) {
  let m: { t?: string; nonce?: string; sid?: string }
  try { m = JSON.parse(text) } catch { return }
  if (m.t === 'challenge' && m.nonce && me) sock.send(JSON.stringify({ t: 'hello', pub: b64(me.pub), sig: b64(await relayProof(me, m.nonce)) }))
  else if (m.t === 'ready') { retry = 0; set('online') }
  else if (m.t === 'open' && m.sid) open(m.sid)
  else if (m.t === 'close' && m.sid) end(m.sid, false)
}

const frame = (sid: string, b: Uint8Array) => {
  const f = new Uint8Array(8 + b.length)
  f.set(new TextEncoder().encode(sid)); f.set(b, 8)
  ws?.send(f)
}

function end(sid: string, tell: boolean) {
  const s = sessions.get(sid)
  if (!s) return
  sessions.delete(sid)
  s.inbox.close()
  if (tell) ws?.send(JSON.stringify({ t: 'close', sid }))
  if (s.ch) changed()
}

function open(sid: string) {
  if (sessions.size >= 16 || !me) return void ws?.send(JSON.stringify({ t: 'close', sid }))
  const s: Session = { sid, inbox: new Inbox(), q: Promise.resolve() }
  sessions.set(sid, s)
  desktopHandshake({ inbox: s.inbox, send: b => frame(sid, b) }, me, {
    known: async pub => devices.some(d => d.pub === b64(pub)),
    pair: (pub, ask, code) => confirmPair(pub, ask.secret, ask.name, code),
  }).then(async ({ channel, phone }) => {
    if (sessions.get(sid) !== s) return
    s.ch = channel
    s.phone = await keyId(phone)
    await saveDevices(devices.map(d => d.id === s.phone ? { ...d, seen: Date.now() } : d))
  }).catch(e => { console.warn('celular: handshake', e); end(sid, true) })
}

async function confirmPair(pub: Uint8Array, secret: string, name: string, code: string): Promise<boolean> {
  // segredo do QR: vale uma vez, por 2 minutos, e um pedido de cada vez
  if (!invite || invite.until < Date.now() || secret !== invite.secret || pending) return false
  invite = null
  const ok = await new Promise<boolean>(answer => {
    pending = { name: name || 'Celular', code, answer }
    changed()
    setTimeout(() => answer(false), PAIR_MS)
  })
  pending = null
  if (ok) {
    const id = await keyId(pub)
    await saveDevices([...devices.filter(d => d.id !== id), { id, name: name || 'Celular', pub: b64(pub), added: Date.now() }])
  } else changed()
  return ok
}

function incoming(s: Session, b: Uint8Array<ArrayBuffer>) {
  const ch = s.ch
  if (!ch) return s.inbox.push(b)
  s.q = s.q.then(async () => {
    let m: unknown
    try { m = await ch.open(b) } catch { return end(s.sid, true) }
    if (m === undefined) return
    const { i, c, a } = m as { i?: unknown; c?: unknown; a?: unknown }
    if (typeof i !== 'number' || typeof c !== 'string') return
    let reply: unknown
    try {
      reply = { i, v: pack(await answer(c, unpack(a) as Record<string, unknown> | undefined)) }
      // o celular gravou: a janela do computador e os outros celulares recarregam
      if (c === 'db_execute') { remoteChanged(); pushChange() }
    } catch (e) { reply = { i, e: e instanceof Error ? e.message : String(e) } }
    send(s, reply)
  })
}

async function send(s: Session, v: unknown) {
  if (!s.ch) return
  for (const f of await s.ch.seal(v)) if (sessions.get(s.sid) === s) frame(s.sid, f)
}

let pushTimer: ReturnType<typeof setTimeout> | undefined
function pushChange() {
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => { for (const s of sessions.values()) void send(s, { ev: 'db' }) }, 300)
}

function restart() {
  clearTimeout(retryTimer); clearInterval(beat)
  const old = ws; ws = null; old?.close()
  for (const s of sessions.values()) s.inbox.close()
  sessions.clear()
  invite = null; pending?.answer(false); retry = 0
  if (on) connect(); else set('off')
}

export function configure(next: { on: boolean; relay: string }) {
  if (next.on === on && next.relay === relay) return
  on = next.on; relay = next.relay.trim()
  try { localStorage.setItem(PREFS, JSON.stringify({ on, relay })) } catch { /* sem storage: vale só nesta abertura */ }
  restart()
}

export function pair() {
  if (!on) throw new Error('O acesso pelo celular está desligado.')
  invite = { secret: b64(random(16)), until: Date.now() + PAIR_MS }
  setTimeout(changed, PAIR_MS + 50)
  changed()
}
export const confirm = (ok: boolean) => pending?.answer(ok)

export async function forget(id: string) {
  await saveDevices(devices.filter(d => d.id !== id))
  for (const s of [...sessions.values()]) if (s.phone === id) end(s.sid, true)
}

/** Chamada uma vez no boot da janela do computador. */
export async function startPhone() {
  setBroadcast(pushChange)
  try {
    me = await identity()
    deviceId = await keyId(me.pub)
    devices = await kvGet<Device[]>('devices') ?? []
  } catch (e) { return set('error', `Não consegui ler a chave deste computador: ${e instanceof Error ? e.message : String(e)}`) }
  let prefs = { on: false, relay: '' }
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') } } catch { /* preferências ilegíveis: desligado */ }
  configure(prefs)
  changed()
}
