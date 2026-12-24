import { describe, expect, it } from 'vitest'
import { dividirAporte } from './aporte'

describe('dividirAporte', () => {
  it('exemplo da spec: RF 800, Ação 200, metas 50/50, aporte 200 → Ação 200', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 80000, weight: 50 }, { key: 'Ação', currentCents: 20000, weight: 50 }], 20000)
    expect(r.get('Ação')).toBe(20000); expect(r.has('renda_fixa')).toBe(false)
  })
  it('pesos diferentes: A {0, peso 2}, B {0, peso 1}, aporte 300 → 200 e 100', () => {
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 2 }, { key: 'B', currentCents: 0, weight: 1 }], 300)
    expect(r.get('A')).toBe(200); expect(r.get('B')).toBe(100)
  })
  it('proporcional à falta quando Σfaltas > aporte: A {0}, B {300}, C {0}, pesos iguais, aporte 150 → A 75, C 75', () => {
    // total 450, alvo 150 cada, faltas 150/0/150 = 300 > 150
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 1 }, { key: 'B', currentCents: 300, weight: 1 }, { key: 'C', currentCents: 0, weight: 1 }], 150)
    expect(r.get('A')).toBe(75); expect(r.get('C')).toBe(75); expect(r.has('B')).toBe(false)
  })
  it('soma exata em centavos com divisão que não fecha (aporte 100, três faltas iguais) → 34/33/33', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }, { key: 'b', currentCents: 0, weight: 1 }, { key: 'c', currentCents: 0, weight: 1 }], 100)
    expect([...r.values()].reduce((s, v) => s + v, 0)).toBe(100)
    expect(Object.fromEntries(r)).toEqual({ a: 34, b: 33, c: 33 }) // empate: ordem da chave
  })
  it('centavo que sobra vai para a maior falta, não para a primeira chave', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }, { key: 'b', currentCents: 0, weight: 2 }], 100)
    expect(Object.fromEntries(r)).toEqual({ a: 33, b: 67 })
  })
  it('parte inteira exata não perde centavo por float', () => {
    const r = dividirAporte([[0, 10], [475, 5], [0, 8], [827, 7], [0, 8]].map(([currentCents, weight], i) => ({ key: `k${i}`, currentCents, weight })), 65)
    expect(Object.fromEntries(r)).toEqual({ k0: 25, k2: 20, k4: 20 })
  })
  it('item de peso 0 entra no total mas não recebe', () => {
    const r = dividirAporte([{ key: 'dolar', currentCents: 50000, weight: 0 }, { key: 'Ação', currentCents: 0, weight: 100 }], 10000)
    expect(r.get('Ação')).toBe(10000); expect(r.has('dolar')).toBe(false)
  })
  it('item acima da meta não recebe: RF 900 peso 50, Ação 100 peso 50, aporte 100 → Ação 100', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 900, weight: 50 }, { key: 'Ação', currentCents: 100, weight: 50 }], 100)
    expect(r.get('Ação')).toBe(100); expect(r.has('renda_fixa')).toBe(false)
  })
  it('sem nenhum peso > 0 devolve mapa vazio', () => {
    expect(dividirAporte([{ key: 'a', currentCents: 100, weight: 0 }], 500).size).toBe(0)
  })
  it('aporte 0 devolve mapa vazio', () => { expect(dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }], 0).size).toBe(0) })
})
