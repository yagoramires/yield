import { describe, expect, it } from 'vitest'
import { disabledFrom } from './Wizard'
import { migrateOnboarding } from './state'
import { tipPosition, union } from './Tour'

const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { get length() { return m.size }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage
}

describe('migrateOnboarding', () => {
  it('valor antigo vai para a primeira conta; a segunda começa no setup', () => {
    const s = mem({ 'yield.setup': '2', 'yield.tour': 'pendente', 'yield.route': 'inicio' })
    migrateOnboarding(s, 'a')
    expect(s.getItem('yield.setup@a')).toBe('2'); expect(s.getItem('yield.tour@a')).toBe('pendente'); expect(s.getItem('yield.setup')).toBeNull()
    migrateOnboarding(s, 'b')
    expect(s.getItem('yield.setup@b')).toBe('0'); expect(s.getItem('yield.tour@b')).toBeNull()
  })
  it('quem já usava sem setup guardado não vê o wizard; aparelho novo vê', () => {
    const old = mem({ 'yield.route': 'inicio' }); migrateOnboarding(old, 'a'); expect(old.getItem('yield.setup@a')).toBe('done')
    const fresh = mem(); migrateOnboarding(fresh, 'a'); expect(fresh.getItem('yield.setup@a')).toBe('0')
  })
})

describe('union', () => {
  it('cobre os elementos visíveis e ignora os escondidos', () => {
    expect(union([{ left: 10, top: 100, right: 180, bottom: 120 }, { left: 0, top: 0, right: 0, bottom: 0 }, { left: 12, top: 120, right: 170, bottom: 220 }]))
      .toEqual({ left: 10, top: 100, right: 180, bottom: 220 })
  })
  it('nada visível: a parada sai do tour', () => {
    expect(union([{ left: 0, top: 0, right: 0, bottom: 0 }])).toBeNull()
    expect(union([])).toBeNull()
  })
})

describe('tipPosition', () => {
  const win = { w: 1280, h: 800 }
  const tip = { w: 260, h: 140 }
  it('ao lado do destaque, sem passar da borda de baixo', () => {
    expect(tipPosition({ left: 10, top: 100, right: 180, bottom: 120 }, tip, win)).toEqual({ left: 194, top: 100 })
    expect(tipPosition({ left: 10, top: 760, right: 180, bottom: 790 }, tip, win)).toEqual({ left: 194, top: 648 })
  })
  it('sem espaço à direita vai para baixo', () => {
    expect(tipPosition({ left: 1100, top: 100, right: 1200, bottom: 130 }, tip, win)).toEqual({ left: 1008, top: 144 })
  })
  it('destaque embaixo, sem espaço à direita (barra do celular): sobe', () => {
    expect(tipPosition({ left: 20, top: 760, right: 110, bottom: 816 }, tip, { w: 390, h: 844 })).toEqual({ left: 20, top: 606 })
  })
})

describe('disabledFrom', () => {
  it('desliga o que não foi marcado', () => {
    expect(disabledFrom(['gastos'])).toEqual(['orcamento', 'investimentos', 'bens'])
    expect(disabledFrom(['gastos', 'orcamento', 'investimentos', 'bens'])).toEqual([])
  })
})

describe('migrateOnboarding com marca do servidor', () => {
  it('conta que já fez o setup em outro aparelho não vê o wizard de novo', () => {
    const s = new Map<string, string>()
    const st = { get length() { return s.size }, key: (i: number) => [...s.keys()][i] ?? null, getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => { s.set(k, v) }, removeItem: (k: string) => { s.delete(k) }, clear: () => s.clear() } as Storage
    migrateOnboarding(st, 'a', true)
    expect(st.getItem('yield.setup@a')).toBe('done')
    migrateOnboarding(st, 'b')
    expect(st.getItem('yield.setup@b')).toBe('0')
  })
})
