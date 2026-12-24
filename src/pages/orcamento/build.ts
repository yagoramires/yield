import type { BudgetLine, Category } from '../../domain/records'
import type { PlanItem } from '../../domain/planoAuto'
import { monthOf } from '../../domain/money'
import type { Cents, ISODate, Month } from '../../domain/types'

export function monthProgress(month: Month, today: ISODate): number {
  const cur = monthOf(today)
  if (month !== cur) return month < cur ? 1 : 0
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return Number(today.slice(8, 10)) / days
}

/** Onde o gasto fecha no ritmo atual; null no primeiro instante do mês e fora do mês corrente. */
export const pace = (realCents: Cents, progress: number): Cents | null => (progress > 0 && progress < 1 ? Math.round(realCents / progress) : null)

// planejado = saídas que contam como gasto mais a meta dos variáveis (o limite total ou a soma das metas por categoria);
// reservado = investimentos (bloco ou categoria fora do gasto), que o Resumo não soma
export function spendingPlan(lines: BudgetLine[], categories: Category[], goals: Map<string, Cents> = new Map()): { plannedCents: Cents; reservedCents: Cents } {
  const off = new Set(categories.filter(c => !c.countsAsSpending).map(c => c.id))
  let plannedCents = 0, reservedCents = 0
  for (const l of lines) {
    if (l.kind !== 'saida') continue
    if (l.grupo === 'meta' || (l.categoryId && off.has(l.categoryId))) reservedCents += l.amountCents
    else if (!(l.grupo === 'variavel' && l.installmentTotal === null && goals.has('variaveis'))) plannedCents += l.amountCents // com limite total, a linha à mão já está nele
  }
  const cats = [...goals].filter(([k]) => k.startsWith('cat:')).reduce((s, [, v]) => s + v, 0)
  return { plannedCents: plannedCents + (goals.get('variaveis') ?? cats), reservedCents }
}

/**
 * O plano do mês como linhas de orçamento, para casar com os lançamentos (pago, fora do plano): fixos, parcelas e entradas com o
 * valor e a categoria ajustados, mais as linhas criadas no plano. Limites de categoria e metas do guardado não são linhas.
 */
export function planLines(plan: PlanItem[], month: Month): BudgetLine[] {
  return plan.filter(it => it.bloco !== 'guardado' && !/^(var|guard):/.test(it.key)).map((it, i) => ({
    installmentCurrent: null, installmentTotal: null, sourceId: null, sourceKey: null, recurring: true, ...it.line,
    id: it.line?.id ?? `ov:${it.key}`, month, position: i, kind: it.bloco === 'entrada' ? 'entrada' : 'saida', name: it.name, amountCents: it.amountCents,
    categoryId: it.categoryId, grupo: it.bloco === 'entrada' ? null : it.bloco === 'variavel' ? 'variavel' : 'fixo',
  }))
}
