import { describe, expect, it, vi } from 'vitest'
import { decode, encode } from './codec'

const invoke = vi.fn()
vi.mock('@supabase/supabase-js', () => ({ FunctionRegion: { SaEast1: 'sa-east-1' }, createClient: () => ({ functions: { invoke } }) }))
const { invokeData } = await import('./supabase')

describe('invokeData', () => {
  it('resposta que o supabase-js já leu como JSON volta como o texto do codec, inclusive string solta', async () => {
    for (const v of ['3f0c-id', new Map([['a', 1]]), null]) {
      invoke.mockResolvedValueOnce({ data: JSON.parse(encode(v)), error: null })
      expect(decode(await invokeData({ owner: 'o', fn: 'x.y', args: '[]' }))).toEqual(v)
    }
    expect(invoke).toHaveBeenCalledWith('data', { body: { owner: 'o', fn: 'x.y', args: '[]' }, region: 'sa-east-1' })
  })

  it('erro HTTP rejeita com o corpo { error } do servidor', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { context: new Response('{"error":"sem acesso"}', { status: 403 }) } })
    await expect(invokeData({ owner: 'o', fn: 'x.y', args: '[]' })).rejects.toEqual({ error: 'sem acesso' })
  })
})
