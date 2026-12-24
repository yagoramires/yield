import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BINANCE_BASE } from './binance'

const invoke = vi.fn()
const rpc = vi.fn()
vi.mock('@supabase/supabase-js', () => ({ FunctionRegion: { SaEast1: 'sa-east-1' }, createClient: () => ({ functions: { invoke }, rpc }) }))
const { clearBinanceCredentials, getBinanceSend, setBinanceCredentials } = await import('./secrets')

beforeEach(() => { invoke.mockReset(); rpc.mockReset(); rpc.mockResolvedValue({ data: null, error: null }) })

describe('chave da Binance', () => {
  it('grava no Vault do dono com trim, em JSON; vazio lança sem chamar o banco', async () => {
    await setBinanceCredentials('o1', ' k ', ' s\n')
    expect(rpc).toHaveBeenCalledWith('yield_set_secret', { owner: 'o1', kind: 'binance', value: '{"apiKey":"k","secret":"s"}' })
    rpc.mockClear()
    await expect(setBinanceCredentials('o1', '', 's')).rejects.toThrow('Preencha')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('sem chave não há send; com ela o GET vai para a função só com dono, caminho e consulta', async () => {
    rpc.mockResolvedValueOnce({ data: false, error: null })
    expect(await getBinanceSend('o1')).toBeNull()
    expect(rpc).toHaveBeenLastCalledWith('yield_has_secret', { owner: 'o1', kind: 'binance' })
    rpc.mockResolvedValueOnce({ data: true, error: null })
    const send = (await getBinanceSend('o1'))!
    invoke.mockResolvedValueOnce({ data: { status: 200, body: '{"balances":[]}', retryAfter: null }, error: null })
    const res = await send(`${BINANCE_BASE}/api/v3/account?timestamp=1&recvWindow=10000`)
    expect(await res.json()).toEqual({ balances: [] })
    expect(invoke).toHaveBeenLastCalledWith('binance', { body: { owner: 'o1', path: '/api/v3/account?timestamp=1&recvWindow=10000' }, region: 'sa-east-1' })
  })

  it('apagar tira só a chave da Binance do dono', async () => {
    await clearBinanceCredentials('o1')
    expect(rpc).toHaveBeenCalledWith('yield_clear_secret', { owner: 'o1', kind: 'binance' })
  })
})
