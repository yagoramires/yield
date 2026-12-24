import { PERFIS } from '../../domain/perfis'
import { PERGUNTAS_PADRAO, respostasDoTicker } from '../../domain/diagrama'
import type { CorporateEvent } from '../../domain/types'
import type { Portfolio } from '../../domain/portfolio'
import { aplicarRespostas, avisosPerfil, lerMetas, notasDaCarteira, novaPerguntaId, validarAporte, validarPergunta } from './build'

test('avisosPerfil: meta sem posição e posição sem meta', () => {
  expect(avisosPerfil(PERFIS[2].metas, ['Ação', 'FII', 'ETF', 'renda_fixa'])).toEqual({ semPosicao: ['exterior', 'cripto'], semMeta: ['ETF'] })
})

test('avisosPerfil: meta 0 é o mesmo que sem meta', () => {
  expect(avisosPerfil({ FII: 0, cripto: 0 }, ['FII'])).toEqual({ semPosicao: [], semMeta: ['FII'] })
})

test('validarAporte aceita R$ e milhar; recusa zero e texto', () => {
  expect(validarAporte('R$ 1.500,50')).toBe(150050)
  expect(validarAporte('R$\u00a0200')).toBe(20000)
  expect(() => validarAporte('0')).toThrow('maior que zero')
  expect(() => validarAporte('abc')).toThrow('inválido')
  expect(() => validarAporte('')).toThrow('informe')
})

test('notasDaCarteira: ETF sem nota, Ação e FII pelo questionário', () => {
  const p = { rows: [{ ticker: 'BOVA11', assetType: 'ETF' }, { ticker: 'WEGE3', assetType: 'Ação' }, { ticker: 'HGLG11', assetType: 'FII' }, { ticker: 'ITSA4', assetType: 'Ação' }] } as unknown as Portfolio
  const respostas = { BOVA11: { 'acoes-divida': true }, WEGE3: { 'acoes-divida': true, 'acoes-porte': true }, HGLG11: { 'fii-pvp': false } }
  expect([...notasDaCarteira(p, { perguntas: PERGUNTAS_PADRAO, respostas, events: [] })]).toEqual([['BOVA11', null], ['WEGE3', 2], ['HGLG11', -1], ['ITSA4', null]])
})

test('lerMetas: ignora vazio e inválido; aviso de soma só com meta válida', () => {
  const rows = ['Ação', 'FII', 'ETF'] as const
  const ler = (d: Parameters<typeof lerMetas>[0]) => lerMetas(d, [...rows])
  expect(ler({})).toEqual({ metas: {}, soma: 0, invalida: false, avisoSoma: false })
  expect(ler({ 'Ação': ' 12,5 ', FII: '', ETF: '0' })).toEqual({ metas: { 'Ação': 12.5 }, soma: 12.5, invalida: false, avisoSoma: true })
  expect(ler({ 'Ação': 'x' })).toMatchObject({ metas: {}, invalida: true, avisoSoma: false })
  expect(ler({ 'Ação': '101' }).invalida).toBe(true)
})

test('lerMetas: tolerância de 0,01 na soma', () => {
  const aviso = (a: string, b: string, c: string) => lerMetas({ 'Ação': a, FII: b, ETF: c }, ['Ação', 'FII', 'ETF']).avisoSoma
  expect(aviso('33,33', '33,33', '33,33')).toBe(false)
  expect(aviso('50', '49,99', '')).toBe(false)
  expect(aviso('50', '50,01', '')).toBe(false)
  expect(aviso('50', '49,98', '')).toBe(true)
  expect(aviso('50', '50,02', '')).toBe(true)
})

test('validarPergunta apara os espaços das pontas', () => {
  expect(validarPergunta({ criterio: '  Dívida ', texto: ' É baixa?\n' })).toEqual({ criterio: 'Dívida', texto: 'É baixa?' })
})

test('validarPergunta recusa vazio e critério com mais de 24 caracteres', () => {
  expect(() => validarPergunta({ criterio: '  ', texto: 'x' })).toThrow('critério')
  expect(() => validarPergunta({ criterio: 'x', texto: ' \n' })).toThrow('pergunta')
  expect(() => validarPergunta({ criterio: 'a'.repeat(25), texto: 'x' })).toThrow('24')
  expect(validarPergunta({ criterio: ` ${'a'.repeat(24)} `, texto: 'x' }).criterio).toHaveLength(24)
})

afterEach(() => { vi.useRealTimers() })

test('novaPerguntaId segue <modelo>-<n> e não repete, nem o id de uma pergunta removida', () => {
  vi.useFakeTimers({ now: 1000 })
  const existentes = [{ id: 'fii-1000', criterio: 'a', texto: 'a' }, { id: 'fii-1001', criterio: 'b', texto: 'b' }]
  expect(novaPerguntaId('fii', existentes)).toBe('fii-1002')
  vi.setSystemTime(2000)
  expect(novaPerguntaId('fii', [])).toBe('fii-2000')
})

describe('aplicarRespostas', () => {
  const troca: CorporateEvent[] = [{ id: 'e1', kind: 'mudanca_ticker', ticker: 'VIIA3', newTicker: 'BHIA3', date: '2023-09-01' }]

  it('grava no ticker atual sem tocar nos outros', () => {
    const todas = { ITSA4: { a: true } }
    expect(aplicarRespostas(todas, 'bhia3f', { b: false }, [])).toEqual({ ITSA4: { a: true }, BHIA3: { b: false } })
    expect(todas).toEqual({ ITSA4: { a: true } })
  })

  it('pular tira a resposta, e sem nenhuma o ticker some', () => {
    expect(aplicarRespostas({ BHIA3: { a: true, b: true } }, 'BHIA3', { b: true }, [])).toEqual({ BHIA3: { b: true } })
    expect(aplicarRespostas({ BHIA3: { a: true } }, 'BHIA3', {}, [])).toEqual({})
  })

  it('no ticker renomeado, apaga o antigo e a resposta pulada não volta', () => {
    const todas = { VIIA3: { a: true, b: true }, BHIA3: { c: false }, ITSA4: { a: true } }
    const { a: _, ...editadas } = respostasDoTicker('BHIA3', todas, troca)
    const salvas = aplicarRespostas(todas, 'BHIA3', editadas, troca)
    expect(salvas).toEqual({ BHIA3: { b: true, c: false }, ITSA4: { a: true } })
    expect(respostasDoTicker('BHIA3', salvas, troca)).toEqual({ b: true, c: false })
  })
})
