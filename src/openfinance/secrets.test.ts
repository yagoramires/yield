import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc }) }))
const { clearPluggyCredentials, hasPluggyCredentials, setPluggyCredentials } = await import('./secrets')

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: null, error: null }) })

describe('credenciais da Pluggy', () => {
  it('grava no Vault do dono com trim, em JSON; vazio lança sem chamar o banco', async () => {
    await setPluggyCredentials('o1', '  id ', ' segredo\n')
    expect(rpc).toHaveBeenCalledWith('yield_set_secret', { owner: 'o1', kind: 'pluggy', value: '{"clientId":"id","clientSecret":"segredo"}' })
    rpc.mockClear()
    await expect(setPluggyCredentials('o1', 'id', '  ')).rejects.toThrow('Preencha')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('presença e apagar só da Pluggy do dono', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null })
    expect(await hasPluggyCredentials('o1')).toBe(true)
    expect(rpc).toHaveBeenLastCalledWith('yield_has_secret', { owner: 'o1', kind: 'pluggy' })
    await clearPluggyCredentials('o1')
    expect(rpc).toHaveBeenLastCalledWith('yield_clear_secret', { owner: 'o1', kind: 'pluggy' })
  })
})
