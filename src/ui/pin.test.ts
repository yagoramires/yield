import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { checkBio, checkPin, createLock, enableBio, MAX_TRIES, readLock, removeLock, verified } from './pin'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())
const authData = (flags: number) => { const b = new Uint8Array(37); b[32] = flags; return b.buffer }

it('só o PIN certo abre, e ele não fica guardado às claras', async () => {
  await createLock('ana', '4821')
  expect([...store.values()].join()).not.toContain('4821')
  expect(await checkPin('ana', '0000')).toBe(false)
  expect(await checkPin('ana', '4821')).toBe(true)
  expect(readLock('ana')?.tries).toBe(0)
  expect(readLock('bia')).toBeNull() // outra conta no mesmo aparelho
  removeLock()
  expect(readLock('ana')).toBeNull()
})

it('depois de errar demais, nem o PIN certo abre; reabrir o app não zera a conta', async () => {
  await createLock('ana', '4821')
  for (let i = 0; i < MAX_TRIES; i++) await checkPin('ana', '0000')
  expect(readLock('ana')?.tries).toBe(MAX_TRIES)
  expect(await checkPin('ana', '4821')).toBe(false)
})

it('Face ID abre só com a pessoa confirmada pelo aparelho; cancelado, fica o PIN', async () => {
  const get = vi.fn()
  vi.stubGlobal('navigator', { credentials: { create: async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer }), get } })
  await createLock('ana', '4821')
  expect(await checkBio('ana')).toBe(false) // ainda sem passkey
  await enableBio('ana')
  get.mockResolvedValueOnce({ response: { authenticatorData: authData(0x05) } })
  expect(await checkBio('ana')).toBe(true)
  get.mockResolvedValueOnce({ response: { authenticatorData: authData(0x01) } })
  expect(await checkBio('ana')).toBe(false)
  get.mockRejectedValueOnce(new Error('NotAllowedError'))
  expect(await checkBio('ana')).toBe(false)
  expect(verified(authData(0x04))).toBe(true)
})
