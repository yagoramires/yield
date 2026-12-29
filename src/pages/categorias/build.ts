import type { Category, CategoryRule } from '../../domain/records'
import type { Subscription } from '../../domain/assinaturas'
import { fold } from '../../domain/gastos'
import type { Cents, Month } from '../../domain/types'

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

export interface CategoryChange { id: string /* 'sem': sem categoria */; cents: Cents; prevCents: Cents; deltaCents: Cents; same: boolean }

/** Cada categoria contra o mês anterior, da que mais pesou para a que menos pesou; a que zerou também entra. */
export function compareCategories(cur: Map<string, Cents>, prev: Map<string, Cents>): CategoryChange[] {
  return [...new Set([...cur.keys(), ...prev.keys()])].map(id => {
    const cents = cur.get(id) ?? 0, prevCents = prev.get(id) ?? 0, deltaCents = cents - prevCents
    return { id, cents, prevCents, deltaCents, same: Math.abs(deltaCents) < MIN_CHANGE }
  }).filter(c => c.cents > 0 || c.prevCents > 0).sort((a, b) => b.cents - a.cents || b.prevCents - a.prevCents)
}

/** Quanto `cents` é do total, em palavras quando fica perto da metade; começa a frase "… foi em Mercado". */
export function parteDoTotal(cents: Cents, total: Cents): string {
  const p = Math.round((cents / total) * 100)
  return p === 50 ? 'Metade' : p >= 45 && p < 50 ? 'Quase metade' : p > 50 && p <= 55 ? 'Mais da metade' : `${p}%`
}

/** Média por mês da categoria: só meses fechados, a partir do primeiro que tem algum gasto (antes dele não havia dados). */
export function mediaMensal(history: { month: Month; by: Map<string, Cents> }[], id: string, thisMonth: Month): Cents {
  const meses = history.slice(Math.max(0, history.findIndex(h => h.by.size > 0))).filter(h => h.month < thisMonth)
  return meses.length ? Math.round(meses.reduce((s, h) => s + (h.by.get(id) ?? 0), 0) / meses.length) : 0
}
