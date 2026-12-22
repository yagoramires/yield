import { afterEach, describe, expect, it, vi } from 'vitest'
import { BinanceError } from '../cripto/binance'

const invoke = vi.fn()
const rpc = vi.fn()
vi.mock('@supabase/supabase-js', () => ({
  FunctionRegion: { SaEast1: 'sa-east-1' },
  createClient: () => ({ functions: { invoke }, rpc, auth: { getSession: async () => ({ data: { session: { access_token: 'jwt-1' } } }) } }),
}))
const { binanceSend, hasSecret, invite, pluggySync, pluggyTest, proxyFetch, setSecret } = await import('./functions')

afterEach(() => { vi.unstubAllGlobals(); invoke.mockReset(); rpc.mockReset() })

describe('proxyFetch', () => {
  it('host fora da lista rejeita sem chamar nada', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    for (const u of ['https://evil.com/x', 'http://query1.finance.yahoo.com/x', 'https://query1.finance.yahoo.com:8443/x', 'https://api.binance.com/api/v3/account']) {
      await expect(proxyFetch(u)).rejects.toThrow()
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('reescreve para a função quotes com o JWT e devolve a resposta dela', async () => {
    const res = new Response('{"ok":1}', { status: 200 })
    const f = vi.fn(async () => res)
    vi.stubGlobal('fetch', f)
    expect(await proxyFetch('https://query1.finance.yahoo.com/v8/x?a=1', { headers: { 'User-Agent': 'x' } })).toBe(res)
    expect(f).toHaveBeenCalledWith('http://127.0.0.1:54321/functions/v1/quotes?url=https%3A%2F%2Fquery1.finance.yahoo.com%2Fv8%2Fx%3Fa%3D1&forceFunctionRegion=sa-east-1',
      expect.objectContaining({ headers: { Authorization: 'Bearer jwt-1', apikey: 'teste' } }))
  })
})

describe('binanceSend', () => {
  it('manda dono e caminho com a consulta; a resposta da Binance volta como Response', async () => {
    invoke.mockResolvedValueOnce({ data: { status: 429, body: '{"code":-1003}', retryAfter: '30' }, error: null })
    const r = await binanceSend('o1')('https://api.binance.com/api/v3/account?timestamp=1&recvWindow=10000')
    expect(invoke).toHaveBeenCalledWith('binance', { body: { owner: 'o1', path: '/api/v3/account?timestamp=1&recvWindow=10000' }, region: 'sa-east-1' })
    expect(r.status).toBe(429)
    expect(r.headers.get('Retry-After')).toBe('30')
    expect(await r.json()).toEqual({ code: -1003 })
  })

  it('erro da função vira BinanceError: rede quando a Binance não respondeu ou a função não foi alcançada, chave no resto', async () => {
    const send = binanceSend('o1')
    const err = (status: number, error: string) => ({ data: null, error: { message: 'x', context: new Response(JSON.stringify({ error }), { status }) } })
    invoke.mockResolvedValueOnce(err(502, 'rede'))
    await expect(send('https://api.binance.com/api/v3/account')).rejects.toEqual(new BinanceError('Sem conexão com a Binance', 'rede'))
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'Failed to send a request to the Edge Function', context: new TypeError('fetch failed') } })
    await expect(send('https://api.binance.com/api/v3/account')).rejects.toMatchObject({ kind: 'rede' })
    invoke.mockResolvedValueOnce(err(403, 'sem acesso'))
    await expect(send('https://api.binance.com/api/v3/account')).rejects.toEqual(new BinanceError('sem acesso', 'chave'))
  })
})

describe('pluggy-sync', () => {
  it('sync do dono em sa-east-1 com o refresh; erro da função vira Error com a mensagem dela', async () => {
    const res = { accounts: 1, inserted: 2, removed: 0, errors: [], investments: [] }
    invoke.mockResolvedValueOnce({ data: [res], error: null })
    expect(await pluggySync('o1', true)).toEqual(res)
    expect(invoke).toHaveBeenCalledWith('pluggy-sync', { body: { owner: 'o1', refresh: true }, region: 'sa-east-1' })
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: new Response('{"error":"Client ID ou Client Secret inválidos"}', { status: 400 }) } })
    await expect(pluggyTest('o1')).rejects.toThrow('Client ID ou Client Secret inválidos')
    expect(invoke).toHaveBeenLastCalledWith('pluggy-sync', { body: { owner: 'o1', test: true }, region: 'sa-east-1' })
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: new TypeError('fetch failed') } })
    await expect(pluggySync('o1', false)).rejects.toThrow('Sem conexão com o servidor')
  })
})

describe('invite', () => {
  it('manda e-mail e nome em sa-east-1; o 409 vira Error com o texto da função', async () => {
    invoke.mockResolvedValueOnce({ data: { user_id: 'm1' }, error: null })
    expect(await invite('mae@x.com', 'Mãe')).toEqual({ user_id: 'm1' })
    expect(invoke).toHaveBeenCalledWith('invite', { body: { email: 'mae@x.com', name: 'Mãe' }, region: 'sa-east-1' })
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'x', context: new Response('{"error":"Essa pessoa já é acompanhada por alguém"}', { status: 409 }) } })
    await expect(invite('mae@x.com', 'Mãe')).rejects.toThrow('Essa pessoa já é acompanhada por alguém')
  })
})

describe('segredos no Vault', () => {
  it('RPCs com o dono e o tipo; erro do banco lança', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null })
    expect(await hasSecret('o1', 'binance')).toBe(true)
    expect(rpc).toHaveBeenCalledWith('yield_has_secret', { owner: 'o1', kind: 'binance' })
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'sem acesso aos dados de o1' } })
    await expect(setSecret('o1', 'pluggy', 'v')).rejects.toThrow('sem acesso aos dados de o1')
  })
})
