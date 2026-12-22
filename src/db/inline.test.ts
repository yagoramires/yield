import { describe, expect, it } from 'vitest'
import { inlineParams } from './inline'

describe('inlineParams', () => {
  it('troca ? por literais e dobra aspas', () => {
    expect(inlineParams('select ? a, ? b', [1, "McDonald's"])).toBe("select 1 a, 'McDonald''s' b")
  })
  it('ignora ? dentro de aspas', () => {
    expect(inlineParams("select '?' x, ? y", ["D'Ávila"])).toBe("select '?' x, 'D''Ávila' y")
    expect(inlineParams("select 'it''s ?', ?", [1])).toBe("select 'it''s ?', 1")
  })
  it('ignora ? em comentários', () => {
    expect(inlineParams('select ? -- e ?\n, ? /* ? */', [1, 2])).toBe('select 1 -- e ?\n, 2 /* ? */')
  })
  it('null, boolean, bigint', () => {
    expect(inlineParams('insert into t values (?, ?)', [true, null])).toBe('insert into t values (1, NULL)')
    expect(inlineParams('select ?, ?, ?', [false, undefined, 5n])).toBe('select 0, NULL, 5')
  })
  it('string com ? no valor', () => {
    expect(inlineParams('select ?', ['Pagamento? ok'])).toBe("select 'Pagamento? ok'")
  })
  it('número negativo não forma --', () => {
    expect(inlineParams('select ?-?', [1, -5])).toBe('select 1-(-5)')
    expect(inlineParams('select ?', [-0])).toBe('select 0')
  })
  it('identificador entre aspas duplas', () => {
    expect(inlineParams('select a AS "countsAsSpending", ?', [1])).toBe('select a AS "countsAsSpending", 1')
  })
  it('erros', () => {
    expect(() => inlineParams('select ?', [])).toThrow()
    expect(() => inlineParams('select 1', [1])).toThrow()
    expect(() => inlineParams('select ?', [NaN])).toThrow()
    expect(() => inlineParams('select ?', [Infinity])).toThrow()
  })
})
