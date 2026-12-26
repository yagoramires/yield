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

type Totais = { ent: Cents; fix: Cents; var: Cents; guard: Cents }
/**
 * As parcelas do "Vai sobrar": entradas, fixos e guardado valem o maior entre o plano e o que já aconteceu; os variáveis, onde
 * fecham no ritmo atual (o plano, em mês futuro). Mês fechado é só o que aconteceu (o plano, se não há lançamento nele).
 * Sobra = entradas menos as outras três.
 */
export function contaDaSobra(plan: Totais, real: Totais, progress: number): Totais & { sobra: Cents } {
  if (progress >= 1 && Object.values(real).some(v => v !== 0)) return { ...real, sobra: real.ent - real.fix - real.var - real.guard }
  const ent = Math.max(plan.ent, real.ent), fix = Math.max(plan.fix, real.fix), guard = Math.max(plan.guard, real.guard)
  const variaveis = progress <= 0 || progress >= 1 ? plan.var : Math.max(pace(real.var, progress) ?? 0, real.var)
  return { ent, fix, var: variaveis, guard, sobra: ent - fix - variaveis - guard }
}

/**
 * Mês atual com saldo de banco: parte do que há nas contas hoje e soma só o que ainda falta acontecer. Assim o dinheiro que veio
 * de outra conta sua (que não é entrada) e foi investido não deixa o mês negativo. `fixosAPagar` são as linhas ainda não pagas.
 * Os variáveis não entram: o que já foi gasto saiu do saldo ou está na fatura, e o que ainda não foi gasto não é conta a pagar.
 */
export function contaDoSaldo(saldo: Cents, fatura: Cents, fixosAPagar: Cents, plan: Totais, real: Totais, progress: number): Totais & { sobra: Cents } {
  const c = contaDaSobra(plan, real, progress)
  const ent = c.ent - real.ent, guard = c.guard - real.guard
  return { ent, fix: fixosAPagar, var: 0, guard, sobra: saldo - fatura + ent - fixosAPagar - guard }
}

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
