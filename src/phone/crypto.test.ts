import { describe, expect, it, vi } from 'vitest'
import { desktopHandshake, Inbox, keyId, newIdentity, pack, phoneHandshake, unpack, type Identity } from './crypto'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async (cmd: string) => `ran ${cmd}`) }))
vi.mock('../profiles/active', () => ({ activeProfileId: () => 'principal', switchTo: vi.fn() }))
vi.mock('../profiles/store', () => ({ loadProfiles: async () => ({ version: 1, profiles: [{ id: 'principal' }, { id: 'casa' }] }) }))

// as duas pontas ligadas direto, como o relay faria
function wire() {
  const toDesk = new Inbox(), toPhone = new Inbox()
  return { desk: { inbox: toDesk, send: (b: Uint8Array<ArrayBuffer>) => toPhone.push(b) }, phone: { inbox: toPhone, send: (b: Uint8Array<ArrayBuffer>) => toDesk.push(b) } }
}

async function run(desk: Identity, phone: Identity, opts: { device?: string; known?: boolean; secret?: string; accept?: boolean }) {
  const w = wire()
  const codes: string[] = []
  const d = desktopHandshake(w.desk, desk, {
    known: async () => !!opts.known,
    pair: async (_pub, ask, code) => { codes.push(code); return ask.secret === 's3cret' && !!opts.accept },
  })
  const p = phoneHandshake(w.phone, phone, opts.device ?? await keyId(desk.pub), opts.secret ? { secret: opts.secret, name: 'iPhone' } : null, c => codes.push(c))
  p.catch(() => w.desk.inbox.close()) // no app real a conexão cai quando o celular desiste
  const [dr, pr] = await Promise.allSettled([d, p])
  return { dr, pr, codes }
}

describe('canal do celular', () => {
  it('pareia com o mesmo código dos dois lados e troca mensagens cifradas, inclusive grandes', async () => {
    const desk = await newIdentity(), phone = await newIdentity()
    const { dr, pr, codes } = await run(desk, phone, { secret: 's3cret', accept: true })
    expect(dr.status).toBe('fulfilled')
    expect(pr.status).toBe('fulfilled')
    expect(codes).toHaveLength(2)
    expect(codes[0]).toMatch(/^\d{6}$/)
    expect(codes[0]).toBe(codes[1])
    if (dr.status !== 'fulfilled' || pr.status !== 'fulfilled') return
    expect(await keyId(dr.value.phone)).toBe(await keyId(phone.pub))
    const big = { rows: 'x'.repeat(700_000) } // mais de um pedaço de 256 KB
    let got: unknown
    for (const c of await pr.value.seal(big)) got = await dr.value.channel.open(c)
    expect(got).toEqual(big)
    const [c] = await dr.value.channel.seal({ ok: 1 })
    await expect(dr.value.channel.open(c)).rejects.toThrow() // a chave de uma direção não abre a outra
  })

  it('recusa celular desconhecido, segredo errado e computador trocado', async () => {
    const desk = await newIdentity(), phone = await newIdentity(), other = await newIdentity()
    expect((await run(desk, phone, {})).pr.status).toBe('rejected')
    expect((await run(desk, phone, { secret: 'errado', accept: true })).pr.status).toBe('rejected')
    expect((await run(desk, phone, { secret: 's3cret', accept: false })).pr.status).toBe('rejected')
    const wrong = await run(desk, phone, { known: true, device: await keyId(other.pub) })
    expect(wrong.pr.status === 'rejected' && String(wrong.pr.reason)).toMatch(/não é o que foi pareado/)
    expect((await run(desk, phone, { known: true })).pr.status).toBe('fulfilled')
  })

  it('bytes atravessam o JSON', () => {
    const v = unpack(JSON.parse(JSON.stringify(pack({ a: [new Uint8Array([1, 2, 255]).buffer], n: 3 })))) as { a: ArrayBuffer[]; n: number }
    expect([...new Uint8Array(v.a[0])]).toEqual([1, 2, 255])
    expect(v.n).toBe(3)
  })

  it('o celular só chama o que está liberado e segue o perfil do computador', async () => {
    const { answer } = await import('./desktop')
    expect(await answer('db_select', { file: 'x' })).toBe('ran db_select')
    expect(await answer('remote:profile', undefined)).toBe('principal')
    expect(await answer('profile_activate', { id: 'principal' })).toBe('ran profile_activate')
    await expect(answer('profile_activate', { id: 'outro' })).rejects.toThrow(/perfil aberto/)
    expect(await answer('remote:switch', { id: 'casa' })).toBeNull()
    await expect(answer('remote:switch', { id: 'inventado' })).rejects.toThrow(/desconhecido/)
    expect(await answer('vault_set_pluggy', {})).toBe('ran vault_set_pluggy')
    for (const cmd of ['profile_set_pin', 'backup_export', 'profiles_write', 'profile_remove_files', 'ai_post', 'swap_database'])
      await expect(answer(cmd, {})).rejects.toThrow(/não disponível/)
  })
})
