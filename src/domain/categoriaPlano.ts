import type { Category } from './records.ts'

/** Como a categoria entra no plano do mês (coluna `categories.plan_kind`; NULL = inferir). */
export type PlanKind = 'fixo' | 'variavel' | 'guardado' | 'fora'
export type PlanCategory = Category & { planKind?: PlanKind | null; parentId?: string | null }

export const PLAN_KINDS: { value: PlanKind; label: string; tag: string }[] = [
  { value: 'fixo', label: 'Custo fixo', tag: 'fixo' }, { value: 'variavel', label: 'Custo variável', tag: 'variável' },
  { value: 'guardado', label: 'Guardado', tag: 'guardado' }, { value: 'fora', label: 'Fora do plano', tag: 'fora' },
]

// padrões da migração 002 que costumam se repetir todo mês
const FIXO = new Set(['moradia', 'contas', 'saude', 'educacao', 'assinaturas', 'impostos-e-taxas'])

/** `entrada` só para Receita (e o que estiver dentro dela). A escolha salva vence; sub sem escolha segue a categoria de cima. */
export function planKindOf(c: PlanCategory, byId: Map<string, PlanCategory>): PlanKind | 'entrada' {
  const parent = c.parentId ? byId.get(c.parentId) : undefined
  if (c.id === 'receita' || (parent && planKindOf(parent, byId) === 'entrada')) return 'entrada'
  if (c.planKind) return c.planKind
  if (parent) return planKindOf(parent, byId)
  if (c.id === 'investimento') return 'guardado'
  if (!c.countsAsSpending) return 'fora'
  return FIXO.has(c.id) ? 'fixo' : 'variavel'
}

/** "Alimentação › Mercado" para sub, só o nome para categoria de cima. */
export function categoryPath(c: PlanCategory, byId: Map<string, PlanCategory>): { parent: string | null; name: string } {
  const p = c.parentId ? byId.get(c.parentId) : undefined
  return p ? { parent: p.name, name: c.name } : { parent: null, name: c.name }
}

/** Guardado e Fora do plano saem dos gastos do mês: a categoria passa a não contar como gasto (as funções de soma seguem iguais). */
export function asSpending<T extends PlanCategory>(categories: T[]): Map<string, T> {
  const byId = new Map<string, PlanCategory>(categories.map(c => [c.id, c]))
  const out = (c: T) => { const k = planKindOf(c, byId); return k === 'guardado' || k === 'fora' }
  return new Map(categories.map(c => [c.id, c.countsAsSpending && out(c) ? { ...c, countsAsSpending: false } : c]))
}
