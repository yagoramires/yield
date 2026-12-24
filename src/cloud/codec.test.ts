import { decode, encode } from './codec'

describe('codec', () => {
  it('ida e volta preserva Map, Set, Date e null', () => {
    const v = { m: new Map([['a', 1]]), s: new Set([1]), d: new Date(0), n: null }
    expect(decode(encode(v))).toEqual(v)
  })

  it('preserva undefined em propriedade, bigint e aninhados', () => {
    const v = { u: undefined, b: 12345678901234567890n, l: [new Map([[1, new Set(['x'])]]), undefined] }
    const r = decode<typeof v>(encode(v))
    expect(r).toEqual(v)
    expect('u' in r).toBe(true)
    expect(decode(encode(undefined))).toBeUndefined()
  })

  it('__proto__ no JSON vira chave própria, sem trocar o protótipo', () => {
    const r = decode<Record<string, unknown>>('{"__proto__":{"polu":1},"a":1}')
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype)
    expect(Object.hasOwn(r, '__proto__')).toBe(true)
    expect((r as { polu?: number }).polu).toBeUndefined()
  })
})
