import { remoteChanged } from './changes'
import { Inbox, identity, pack, phoneHandshake, unpack, type Channel, type PairAsk } from './crypto'

// Acesso pelo celular, lado do celular: a página vem do relay e cada `invoke` do app vira uma chamada cifrada ao computador.
/** Lido no boot, antes de o celular instalar o seu `__TAURI_INTERNALS__`. */
export const IS_PHONE = typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window)
export const OFFLINE = 'O Yield do computador está fechado ou com o acesso pelo celular desligado.'
let markClosed: () => void = () => {}
/** Resolve quando o canal com o computador cai (ele recarrega ao trocar de perfil). */
export const channelClosed = new Promise<void>(r => { markClosed = r })
const PAIRED = 'yield.celular.computador'
export const pairedDevice = () => { try { return localStorage.getItem(PAIRED) } catch { return null } }
export const forgetDevice = () => { try { localStorage.removeItem(PAIRED) } catch { /* sem storage */ } }

/** Link do QR: `https://relay/#<id do computador>.<segredo>`. */
export function parseInvite(text: string): { url: URL; device: string; secret: string } | null {
  try {
    const url = new URL(text.trim())
    const m = url.hash.match(/^#([\w-]{22})\.([\w-]{22})$/)
    return m ? { url, device: m[1], secret: m[2] } : null
  } catch { return null }
}

export const phoneName = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Celular'

export interface Remote { call(cmd: string, args?: unknown): Promise<unknown>; onClose(f: () => void): void }

export function connect(device: string, pair: PairAsk | null, onCode: (code: string) => void): Promise<Remote> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/p/${device}`)
    ws.binaryType = 'arraybuffer'
    const inbox = new Inbox()
    let ch: Channel | null = null, q: Promise<unknown> = Promise.resolve(), n = 0, closed: (() => void) | null = null, ready = false
    const waiting = new Map<number, { ok(v: unknown): void; fail(e: Error): void }>()
    const beat = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}') }, 20_000)
    ws.onmessage = e => {
      if (typeof e.data === 'string') return
      const b = new Uint8Array(e.data as ArrayBuffer)
      if (!ch) return inbox.push(b)
      const c = ch
      q = q.then(async () => {
        const m = await c.open(b).catch(() => { ws.close(); return undefined }) as { i?: number; v?: unknown; e?: string; ev?: string } | undefined
        if (m?.ev === 'db') return remoteChanged()
        const w = m && typeof m.i === 'number' && waiting.get(m.i)
        if (!w) return
        waiting.delete(m.i!)
        if (typeof m.e === 'string') w.fail(new Error(m.e)); else w.ok(unpack(m.v))
      })
    }
    ws.onclose = e => {
      clearInterval(beat)
      inbox.close()
      for (const w of waiting.values()) w.fail(new Error('Sem conexão com o computador.'))
      waiting.clear()
      if (!ready) reject(new Error(e.code === 4404 ? OFFLINE : 'Não consegui falar com o relay.'))
      else markClosed()
      closed?.()
    }
    ws.onopen = () => {
      identity()
        .then(me => phoneHandshake({ inbox, send: b => ws.send(b) }, me, device, pair, onCode))
        .then(c => {
          ch = c; ready = true
          resolve({
            call: (cmd, args) => new Promise((ok, fail) => {
              const i = ++n
              waiting.set(i, { ok, fail })
              void c.seal({ i, c: cmd, a: pack(args) }).then(fs => fs.forEach(f => ws.send(f)), fail)
            }),
            onClose: f => { closed = f },
          })
          try { localStorage.setItem(PAIRED, device) } catch { /* sem storage: pareia de novo na próxima */ }
        })
        .catch(e => { ready = true; reject(e); ws.close() })
    }
  })
}

/** Faz o `@tauri-apps/api` do app falar com o computador pelo canal. */
export function installTauri(remote: Remote) {
  let cb = 0
  Object.assign(window, {
    __TAURI_INTERNALS__: {
      invoke: (cmd: string, args?: unknown) => remote.call(cmd, args),
      transformCallback: (f: unknown) => { const id = ++cb; Object.assign(window, { [`_${id}`]: f }); return id },
      unregisterCallback: () => {},
      convertFileSrc: (p: string) => p,
      metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    },
  })
}
