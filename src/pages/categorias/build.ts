import type { Category, CategoryRule } from '../../domain/records'
import type { Subscription } from '../../domain/assinaturas'
import { fold } from '../../domain/gastos'
import type { Cents } from '../../domain/types'

export function validateCategoryName(name: string, categories: Category[], exceptId?: string): string {
  const n = name.trim()
  if (!n) throw new Error('Digite um nome para a categoria')
  const key = fold(n)
  if (categories.some(c => c.id !== exceptId && fold(c.name) === key)) throw new Error('Já existe uma categoria com esse nome')
  return n
}

export function totalsOfSubscriptions(subs: Subscription[]) {
  const on = subs.filter(s => s.active)
  return { monthlyCents: on.reduce((a, s) => a + s.monthlyCents, 0), yearlyCents: on.reduce((a, s) => a + s.yearlyCents, 0), active: on.length, stopped: subs.length - on.length }
}

/** Cobranças previstas das ativas até `days` dias à frente, por data; a prevista que já passou (atrasada) entra também. */
export function nextCharges(subs: Subscription[], today: string, days = 30) {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  const list = subs.filter(s => s.active && s.nextDate <= limit).sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  return { list, totalCents: list.reduce((a, s) => a + s.amountCents, 0) }
}

export const deleteImpact = (categoryId: string, rules: CategoryRule[], overrides: Record<string, string>) =>
  ({ rules: rules.filter(r => r.categoryId === categoryId).length, overrides: Object.values(overrides).filter(id => id === categoryId).length })

const MIN_CHANGE = 1000 // menos de R$ 10 de diferença não é mudança que valha mostrar

export interface CategoryChange { id: string /* 'sem': sem categoria */; cents: Cents; prevCents: Cents; deltaCents: Cents; pct: number | null /* null: não teve gasto antes */; same: boolean }

/** Cada categoria contra o mês anterior, da que mais pesou para a que menos pesou; a que zerou também entra. */
export function compareCategories(cur: Map<string, Cents>, prev: Map<string, Cents>): CategoryChange[] {
  return [...new Set([...cur.keys(), ...prev.keys()])].map(id => {
    const cents = cur.get(id) ?? 0, prevCents = prev.get(id) ?? 0, deltaCents = cents - prevCents
    return { id, cents, prevCents, deltaCents, pct: prevCents ? deltaCents / prevCents : null, same: Math.abs(deltaCents) < MIN_CHANGE }
  }).filter(c => c.cents > 0 || c.prevCents > 0).sort((a, b) => b.cents - a.cents || b.prevCents - a.prevCents)
}

export interface Tile<T> { item: T; x: number; y: number; w: number; h: number }

/** Reparte o retângulo em blocos com área proporcional ao valor, o mais quadrados possível. `items` já da maior para a menor, todas > 0. */
export function treemap<T>(items: T[], value: (i: T) => number, x: number, y: number, w: number, h: number): Tile<T>[] {
  if (!items.length) return []
  const scale = (w * h) / items.reduce((s, i) => s + value(i), 0), side = Math.min(w, h)
  const thick = (row: T[]) => row.reduce((s, i) => s + value(i) * scale, 0) / side
  const worst = (row: T[]) => { const t = thick(row); return Math.max(...row.map(i => { const l = (value(i) * scale) / t; return Math.max(l / t, t / l) })) }
  let n = 1
  while (n < items.length && worst(items.slice(0, n + 1)) <= worst(items.slice(0, n))) n++
  const row = items.slice(0, n), t = thick(row)
  let at = 0
  const tiles = row.map(item => {
    const l = (value(item) * scale) / t, tile = w >= h ? { item, x, y: y + at, w: t, h: l } : { item, x: x + at, y, w: l, h: t }
    at += l
    return tile
  })
  return [...tiles, ...(w >= h ? treemap(items.slice(n), value, x + t, y, w - t, h) : treemap(items.slice(n), value, x, y + t, w, h - t))]
}
