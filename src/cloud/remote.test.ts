import { describe, expect, it, vi } from 'vitest'
import { encode } from './codec'
import { createApi, type Invoke } from './remote'

describe('createApi', () => {
  it('manda dono, nome da função e argumentos codificados', async () => {
    const invoke = vi.fn(async () => encode({ txns: [] }))
    const api = createApi(invoke, 'o1')
    await api.gastosRepo.loadGastos()
    expect(invoke).toHaveBeenCalledWith({ owner: 'o1', fn: 'gastosRepo.loadGastos', args: encode([]) })
    await api.gastosRepo.saveCategory('Pets', true)
    expect(invoke).toHaveBeenLastCalledWith({ owner: 'o1', fn: 'gastosRepo.saveCategory', args: encode(['Pets', true]) })
  })

  it('api de sistema marca system: true; a normal não manda o campo', async () => {
    const invoke = vi.fn(async (_: Parameters<Invoke>[0]) => encode(null))
    await createApi(invoke, 'o1', { system: true }).orcamentoRepo.loadOrcamento()
    expect(invoke).toHaveBeenLastCalledWith({ owner: 'o1', fn: 'orcamentoRepo.loadOrcamento', args: encode([]), system: true })
    await createApi(invoke, 'o1').orcamentoRepo.loadOrcamento()
    expect(invoke.mock.lastCall?.[0]).not.toHaveProperty('system')
  })

  it('resposta com Map volta como Map', async () => {
    const api = createApi(async () => encode(new Map([['a', 1]])), 'o1')
    const r: unknown = await api.repo.loadAll()
    expect(r).toEqual(new Map([['a', 1]]))
  })

  it('rejeição { error } vira Error com a mensagem do servidor', async () => {
    const api = createApi(() => Promise.reject({ error: 'sem acesso' }), 'o1')
    await expect(api.gastosRepo.loadGastos()).rejects.toEqual(new Error('sem acesso'))
  })

  it('outro corpo de erro usa message ou msg; sem eles, o JSON inteiro', async () => {
    const fail = (body: unknown) => createApi(() => Promise.reject(body), 'o1').gastosRepo.loadGastos()
    await expect(fail({ message: 'Invalid JWT' })).rejects.toEqual(new Error('Invalid JWT'))
    await expect(fail({ code: 401, msg: 'Missing authorization header' })).rejects.toEqual(new Error('Missing authorization header'))
    await expect(fail({ code: 502 })).rejects.toEqual(new Error('{"code":502}'))
  })

  it('não parece uma Promise', () => {
    const api = createApi(async () => '[]', 'o1') as unknown as Record<string, unknown>
    expect(api.then).toBeUndefined()
    expect((api.repo as Record<string, unknown>).then).toBeUndefined()
  })
})
