import { describe, expect, it } from 'vitest'
import { PERGUNTAS_PADRAO, modeloDe, notaDe, respostasDoTicker } from './diagrama'
import type { CorporateEvent } from './types'

const perguntas = PERGUNTAS_PADRAO.acoes
const [a, b, c, d] = perguntas.map((p) => p.id)
const troca = (id: string, ticker: string, newTicker: string, date: string): CorporateEvent =>
  ({ id, kind: 'mudanca_ticker', ticker, newTicker, date })

describe('diagrama', () => {
  it('PERGUNTAS_PADRAO tem 10 perguntas de ações e 8 de FII, ids únicos', () => {
    const { acoes, fii } = PERGUNTAS_PADRAO
    expect([acoes.length, fii.length]).toEqual([10, 8])
    expect(new Set([...acoes, ...fii].map((p) => p.id)).size).toBe(18)
    expect([...acoes, ...fii].every((p) => p.criterio.length <= 24 && p.texto)).toBe(true)
  })

  it('modeloDe', () => {
    expect(['Ação', 'BDR', 'FII', 'ETF', 'renda_fixa', null, undefined].map(modeloDe))
      .toEqual(['acoes', 'acoes', 'fii', null, null, null, null])
  })

  it('notaDe conta sim − não só das perguntas que existem', () => {
    expect(notaDe({ [a]: true, [b]: true, [c]: true, [d]: false, removida: true }, perguntas))
      .toEqual({ nota: 2, respondidas: 4, total: 10 })
  })

  it('notaDe sem respostas → nota null', () => {
    expect(notaDe({}, perguntas)).toEqual({ nota: null, respondidas: 0, total: 10 })
  })

  it('notaDe pode ser negativa', () => {
    expect(notaDe({ [a]: true, [b]: false, [c]: false, [d]: false }, perguntas).nota).toBe(-2)
  })

  it('respostasDoTicker segue mudança de ticker', () => {
    const events = [troca('1', 'ABCD3', 'WXYZ3', '2026-01-01')]
    expect(respostasDoTicker('WXYZ3', { ABCD3: { x: true } }, events)).toEqual({ x: true })
    expect(respostasDoTicker('WXYZ3', { ABCD3: { x: true, y: true }, WXYZ3: { x: false } }, events))
      .toEqual({ x: false, y: true })
  })

  it('respostasDoTicker segue cadeia de renomeações em ordem de data, com ticker fracionário', () => {
    const events = [troca('2', 'BBBB3', 'CCCC3', '2026-02-01'), troca('1', 'aaaa3f', 'BBBB3', '2026-01-01')]
    expect(respostasDoTicker('CCCC3F', { AAAA3: { x: true } }, events)).toEqual({ x: true })
  })
})
