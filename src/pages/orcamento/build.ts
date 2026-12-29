import type { GastosData } from '../../db/gastosRepo'
import type { OrcamentoData, PlanoData } from '../../db/orcamentoRepo'
import { withSubscriptionPrice, type Subscription } from '../../domain/assinaturas'
import { planKindOf } from '../../domain/categoriaPlano'
import { monthTotals } from '../../domain/gastos'
import { monthOf } from '../../domain/money'
import { averageByCategory, catGoal, custos, goalsAt, outrasEntradas } from '../../domain/orcamento'
import { normsOfKey, staleInstallmentLines, withPurchaseCategory, type Purchase } from '../../domain/parcelas'
import { autoItems, buildPlan, canEditMonth, guardadoPorMes, guardadoStats, monthLines, sumItems, type PlanBloco, type PlanItem } from '../../domain/planoAuto'
import { linhasDoPlano, type BlocoGasto } from '../../domain/potes'
import type { BudgetLine, Category, Possession, Txn } from '../../domain/records'
import { suggestForMonth } from '../../domain/sugestoes'
import type { Cents, ISODate, Month } from '../../domain/types'
import { dismissedFor } from '../../state/autoPlan'

export function monthProgress(month: Month, today: ISODate): number {
  const cur = monthOf(today)
  if (month !== cur) return month < cur ? 1 : 0
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return Number(today.slice(8, 10)) / days
}

/** Onde o gasto fecha no ritmo atual; null no primeiro instante do mês e fora do mês corrente. */
export const pace = (realCents: Cents, progress: number): Cents | null => (progress > 0 && progress < 1 ? Math.round(realCents / progress) : null)

type Totais = { ent: Cents; fix: Cents; var: Cents; guard: Cents }
/** Os dois resultados da tabela do plano, na ordem de uma DRE: o que sobra dos gastos e o que fica depois de guardar. */
export const resultadoDoMes = (t: Totais) => ({ antes: t.ent - t.fix - t.var, fim: t.ent - t.fix - t.var - t.guard })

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

/** O mês da tela Orçamento: o plano por bloco, o que já aconteceu e as linhas de onde saem os totais e os potes. */
export function modeloDoMes({ data, plano, gastos, bens, month, today }: {
  data: OrcamentoData; plano: PlanoData; bens: Possession[]; month: Month; today: ISODate
  gastos: { data: GastosData; categorize(t: Txn): Category | null; subscriptions: Subscription[]; purchases: Purchase[] }
}) {
  const { txns, categories, accounts } = gastos.data
  const cat = gastos.categorize
  const byId = new Map(categories.map(c => [c.id, c]))
  const kinds = new Map(categories.map(c => [c.id, planKindOf(c, byId)]))
  const cats = categories.map(c => ({ id: c.id, name: c.name, parentId: c.parentId ?? null }))
  const nameOf = (id: string | null) => categories.find(c => c.id === id)?.name ?? 'Sem categoria'
  const isG = (c: Category) => kinds.get(c.id) === 'guardado'

  const dismissed = dismissedFor(data.dismissed, month)
  const all = monthLines(data, month, ls => suggestForMonth(month, gastos.subscriptions, txns, cat, ls, dismissed, bens, today, gastos.purchases))
  // compra quitada não segue nos meses copiados do último planejado, nem espera o plano automático gravar
  const stale = new Set(staleInstallmentLines(all, gastos.purchases, monthOf(today)))
  const base = all.filter(l => !stale.has(l))
  const lines = canEditMonth(month, today) ? withSubscriptionPrice(withPurchaseCategory(base, gastos.purchases, txns, cat), gastos.subscriptions) : base // mês fechado não muda

  // limite automático de cada variável: a meta antiga, se houver, senão a média de 3 meses; entra também o que teve gasto no mês
  const goals = goalsAt(data.goals, month), avgs = averageByCategory(txns, cat, month)
  const spentNow = new Map(monthTotals(txns, cat, month).byCategory.map(b => [b.category?.id ?? null, b.cents]))
  const varMap = new Map<string | null, Cents>()
  for (const c of categories) {
    if (kinds.get(c.id) !== 'variavel') continue
    const v = goals.get(catGoal(c.id)) ?? avgs.get(c.id) ?? 0
    if (v > 0 || (spentNow.get(c.id) ?? 0) > 0) varMap.set(c.id, v)
  }
  if ((spentNow.get(null) ?? 0) > 0) varMap.set(null, 0)
  // categoria com ajuste (limite ou meta) entra mesmo sem média, para o ajuste ter onde valer
  const ajustadas = (prefix: string) => new Set(plano.overrides.flatMap(o => (o.key.startsWith(prefix) && byId.has(o.key.slice(prefix.length)) ? [o.key.slice(prefix.length)] : [])))
  for (const id of ajustadas('var:')) if (!varMap.has(id)) varMap.set(id, avgs.get(id) ?? 0)

  // meta automática de cada objetivo: a média do que foi guardado nos 3 meses antes
  const gBy = guardadoPorMes(txns, cat, isG, new Set(data.reservas))
  const gStats = new Map(categories.filter(isG).map(c => [c.id, guardadoStats(gBy.get(c.id), month)]))
  const gAdj = ajustadas('guard:')
  const gMap = new Map([...gStats].filter(([id, s]) => s.avgCents > 0 || s.monthCents !== 0 || plano.targets[id] != null || gAdj.has(id)).map(([id, s]) => [id, s.avgCents]))

  const plan = buildPlan(autoItems(lines, varMap, gMap, nameOf), plano.overrides, month)
  // o apelido é só de exibição: o ajuste gravado na linha continua com o nome dela (`semApelido`)
  const semApelido = new Map(plan.map(i => [i.key, i.name]))
  const aliasOf = (it: PlanItem) => normsOfKey(gastos.purchases, it.line?.sourceKey ?? null).flatMap(n => gastos.data.aliases?.[n] ?? [])[0]
  const of = (b: PlanBloco) => plan.filter(i => i.bloco === b).map(i => ({ ...i, name: aliasOf(i) ?? i.name }))
  const pls = planLines(plan, month)
  const fixedSet = new Set([...kinds].filter(([, k]) => k === 'fixo').map(([id]) => id))
  const real = custos(pls, txns, cat, month, new Map(), fixedSet, gastos.subscriptions)
  const varRows = new Map(real.variaveis.filter(r => r.categoryId === null || kinds.get(r.categoryId) === 'variavel').map(r => [r.categoryId, r]))
  const lineId = (it: PlanItem) => it.line?.id ?? `ov:${it.key}`
  const paid = (it: PlanItem) => real.paid.get(lineId(it))
  const recebidos = outrasEntradas([], txns, accounts, cat, month, { names: gastos.data.ownerNames, companies: gastos.data.companyNames }).reverse()

  const fixos = of('fixo'), variaveis = of('variavel'), guardado = of('guardado'), entradas = of('entrada')
  const linhas = linhasDoPlano({
    fixos, variaveis, guardado,
    pagoCents: it => (paid(it) ? -paid(it)!.amountCents : 0),
    fixasForaDoPlano: real.fixas,
    varRows: [...varRows.values()],
    guardadoMes: new Map([...gStats].map(([id, s]) => [id, s.monthCents])),
  })
  // os cards e os potes saem das mesmas linhas: não têm como discordar
  const soma = (bloco: BlocoGasto, campo: 'plannedCents' | 'realCents') => linhas.reduce((s, l) => s + (l.bloco === bloco ? l[campo] : 0), 0)
  const plan$ = { ent: sumItems(entradas), fix: soma('fixo', 'plannedCents'), var: soma('variavel', 'plannedCents'), guard: soma('guardado', 'plannedCents') }
  const real$ = { ent: recebidos.reduce((s, t) => s + t.amountCents, 0), fix: soma('fixo', 'realCents'), var: soma('variavel', 'realCents'), guard: soma('guardado', 'realCents') }
  const semCat = txns.filter(t => t.date.slice(0, 7) === month && t.amountCents < 0 && cat(t) === null)
  return { semApelido, aliasOf, linhas, kinds, cats, nameOf, plan, fixos, variaveis, guardado, entradas, plan$, real$, real, varRows, paid, recebidos, gStats, gBy, semCat, isG }
}
