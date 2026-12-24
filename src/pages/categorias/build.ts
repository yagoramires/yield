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

/** Categorias que mais subiram (até `n`) e mais caíram (até `n`) contra o mês anterior, em centavos. */
export function biggestChanges(cur: Map<string, Cents>, prev: Map<string, Cents>, n: number): { id: string; deltaCents: Cents; pct: number | null }[] {
  const all = [...new Set([...cur.keys(), ...prev.keys()])].map(id => {
    const before = prev.get(id) ?? 0
    const deltaCents = (cur.get(id) ?? 0) - before
    return { id, deltaCents, pct: before ? deltaCents / before : null }
  }).filter(c => Math.abs(c.deltaCents) >= MIN_CHANGE)
  return [
    ...all.filter(c => c.deltaCents > 0).sort((a, b) => b.deltaCents - a.deltaCents).slice(0, n),
    ...all.filter(c => c.deltaCents < 0).sort((a, b) => a.deltaCents - b.deltaCents).slice(0, n),
  ]
}
