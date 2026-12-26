import type { BudgetLine, Category, IncomeSource, Txn } from './records.ts'
import { fold } from './gastos.ts'
import { addMonths, monthOf } from './money.ts'
import { blocoOf, copyLines, investDest, withSources } from './orcamento.ts'
import type { Suggestion } from './sugestoes.ts'
import type { Cents, ISODate, Month } from './types.ts'

// Orçamento automático: o plano do mês se monta sozinho (fixos que se repetem, parcelas, fontes de renda, assinaturas, média de 3 meses
// das categorias variáveis e do guardado) e a pessoa só ajusta. Ajuste vale do mês dele em diante, ou só nele; meses passados não mudam.

export type PlanBloco = 'entrada' | 'fixo' | 'variavel' | 'guardado'
/** Ajuste da pessoa numa linha do plano. Sem `removed` e sem valor/nome/categoria é "voltar ao automático" a partir de `fromMonth`. */
export interface PlanOverride { key: string; fromMonth: Month; onlyMonth: boolean; removed: boolean; amountCents: Cents | null; name: string | null; categoryId: string | null; bloco: PlanBloco | null }
export interface PlanItem {
  key: string; bloco: PlanBloco; name: string; categoryId: string | null; amountCents: Cents
  line: BudgetLine | null /* a linha de onde veio (fixo, parcela, fonte) */
  edited: 'mes' | 'diante' | null /* ajuste só deste mês, ou dele em diante */; since: Month | null /* mês do ajuste que vale */
}

/** Chave estável da linha entre os meses (o id muda a cada mês): a fonte, a sugestão sem o mês, ou o nome. */
export function lineKey(l: Pick<BudgetLine, 'kind' | 'name' | 'sourceId' | 'sourceKey'>): string {
  if (l.sourceId) return `fonte:${l.sourceId}`
  if (l.sourceKey && /^(sub|parc|bem):/.test(l.sourceKey)) return l.sourceKey.replace(/@\d{4}-\d{2}$/, '')
  return `linha:${l.kind}:${fold(l.name)}`
}

const blocoOfLine = (l: BudgetLine): PlanBloco => {
  if (l.kind === 'entrada') return 'entrada'
  const b = blocoOf(l)
  return b === 'variavel' ? 'variavel' : b === 'meta' ? 'guardado' : 'fixo'
}

/**
 * Linhas-base do mês: as gravadas, se o mês existe (o mês corrente é mantido pelo autoPlan); senão as do último mês planejado antes dele
 * levadas até ele (parcelas avançam, só as recorrentes), mais as fontes de renda e as sugestões do mês (assinaturas, parcelas, bens).
 */
export function monthLines(o: { months: Month[]; lines: BudgetLine[]; sources: IncomeSource[] }, month: Month, suggest: (lines: BudgetLine[]) => Suggestion[]): BudgetLine[] {
  if (o.months.includes(month)) return o.lines.filter(l => l.month === month)
  const prev = o.months.filter(m => m < month).at(-1)
  const base = withSources(prev ? copyLines(o.lines.filter(l => l.month === prev), o.sources, month) : [], o.sources, month)
  const lines: BudgetLine[] = base.map((l, i) => ({ ...l, id: `auto:${month}:${i}`, month }))
  const sug = suggest([...o.lines, ...lines]).map((s, i): BudgetLine => ({
    id: `auto:${month}:s${i}`, month, kind: 'saida', name: s.name, amountCents: s.amountCents, recurring: s.recurring, position: lines.length + i, categoryId: s.categoryId,
    installmentCurrent: s.installmentCurrent, installmentTotal: s.installmentTotal, sourceId: null, sourceKey: s.key, grupo: 'fixo',
  }))
  return [...lines, ...sug]
}

/** Itens automáticos: as linhas do mês, o limite de cada categoria variável e a meta de cada objetivo do guardado. */
export function autoItems(lines: BudgetLine[], variaveis: Map<string | null, Cents>, guardado: Map<string, Cents>, nameOf: (id: string | null) => string): PlanItem[] {
  const seen = new Map<string, number>()
  const fromLines = lines.map((l): PlanItem => {
    const k = lineKey(l), n = (seen.get(k) ?? 0) + 1
    seen.set(k, n)
    return { key: n > 1 ? `${k}#${n}` : k, bloco: blocoOfLine(l), name: l.name, categoryId: l.categoryId, amountCents: l.amountCents, line: l, edited: null, since: null }
  })
  const of = (bloco: PlanBloco, prefix: string, m: Map<string | null, Cents>) =>
    [...m].map(([id, cents]): PlanItem => ({ key: `${prefix}:${id ?? 'sem'}`, bloco, name: nameOf(id), categoryId: id, amountCents: cents, line: null, edited: null, since: null }))
  return [...fromLines, ...of('variavel', 'var', variaveis), ...of('guardado', 'guard', guardado)]
}

const isReset = (o: PlanOverride) => !o.removed && o.amountCents === null && o.name === null && o.categoryId === null

/** Ajuste que vale em `month` para cada linha: o "só este mês" dele, senão o mais recente feito até ele. */
export function overridesAt(os: PlanOverride[], month: Month): Map<string, PlanOverride> {
  const out = new Map<string, PlanOverride>()
  for (const o of os) {
    if (o.onlyMonth ? o.fromMonth !== month : o.fromMonth > month) continue
    const cur = out.get(o.key)
    if (!cur || (o.onlyMonth && !cur.onlyMonth) || (!o.onlyMonth && !cur.onlyMonth && o.fromMonth > cur.fromMonth)) out.set(o.key, o)
  }
  return out
}

/** O plano do mês: os itens automáticos com os ajustes que valem nele, mais as linhas que a pessoa criou. */
export function buildPlan(auto: PlanItem[], os: PlanOverride[], month: Month): PlanItem[] {
  const eff = overridesAt(os, month)
  const tag = (o: PlanOverride) => ({ edited: o.onlyMonth ? 'mes' as const : 'diante' as const, since: o.fromMonth })
  const out: PlanItem[] = []
  for (const it of auto) {
    const o = eff.get(it.key)
    if (!o || isReset(o)) out.push(it)
    else if (!o.removed) out.push({ ...it, name: o.name ?? it.name, categoryId: o.categoryId ?? it.categoryId, amountCents: o.amountCents ?? it.amountCents, ...tag(o) })
  }
  const known = new Set(auto.map(i => i.key))
  for (const o of eff.values()) {
    // só as criadas pela pessoa: ajuste de linha automática que acabou (última parcela, assinatura cancelada) acaba com ela
    if (!o.key.startsWith('manual:') || known.has(o.key) || o.removed || o.amountCents === null || !o.bloco) continue
    out.push({ key: o.key, bloco: o.bloco, name: o.name ?? '', categoryId: o.categoryId, amountCents: o.amountCents, line: null, ...tag(o) })
  }
  return out
}

/** O ajuste a gravar quando a pessoa muda uma linha em `month` (sempre com todos os campos, para valer sozinho nos meses seguintes). */
export function overrideFor(it: PlanItem, month: Month, onlyMonth: boolean, patch: { name?: string; categoryId?: string | null; amountCents?: Cents; removed?: boolean } = {}): PlanOverride {
  return {
    key: it.key, fromMonth: month, onlyMonth, removed: patch.removed ?? false, bloco: it.bloco,
    name: patch.name ?? it.name, categoryId: patch.categoryId !== undefined ? patch.categoryId : it.categoryId, amountCents: patch.amountCents ?? it.amountCents,
  }
}

/** "Voltar ao automático" em `month`: apaga os ajustes dele em diante e neutraliza os de antes que ainda valeriam; os meses passados ficam. */
export function resetFrom(os: PlanOverride[], month: Month): { deleteFrom: Month; add: PlanOverride[] } {
  const before = overridesAt(os.filter(o => o.fromMonth < month && !o.onlyMonth), month)
  return {
    deleteFrom: month,
    add: [...before.values()].filter(o => !isReset(o)).map(o => ({ key: o.key, fromMonth: month, onlyMonth: false, removed: false, amountCents: null, name: null, categoryId: null, bloco: null })),
  }
}

/** Só o mês corrente e os seguintes se editam: os passados ficam congelados. */
export const canEditMonth = (month: Month, today: ISODate): boolean => month >= monthOf(today)

/** Objetivo do guardado pausado: meta zerada por um ajuste. */
export const isPaused = (it: PlanItem): boolean => it.bloco === 'guardado' && it.edited !== null && it.amountCents === 0

export interface PlanSub { id: string; name: string; totalCents: Cents; items: PlanItem[] }
export interface PlanGroup { id: string; name: string; totalCents: Cents; subs: PlanSub[] }
export const PARCELAS = 'parcelas', SEM = 'sem'

/** Categoria › subcategoria, com as somas: a do grupo é a das subcategorias, que é a dos itens. Parcelas vira um grupo, no fim. */
export function groupItems(items: PlanItem[], cats: { id: string; name: string; parentId: string | null }[]): PlanGroup[] {
  const byId = new Map(cats.map(c => [c.id, c]))
  const sem = { id: SEM, name: 'Sem categoria' }
  const groups = new Map<string, PlanGroup>()
  for (const it of items) {
    const c = it.categoryId ? byId.get(it.categoryId) : undefined
    const parent = c?.parentId ? byId.get(c.parentId) : undefined
    const g0 = it.line?.installmentTotal != null ? { id: PARCELAS, name: 'Parcelas' } : parent ?? c ?? sem
    const s0 = c ?? sem
    const g = groups.get(g0.id) ?? { id: g0.id, name: g0.name, totalCents: 0, subs: [] }
    let s = g.subs.find(x => x.id === s0.id)
    if (!s) { s = { id: s0.id, name: s0.name, totalCents: 0, items: [] }; g.subs.push(s) }
    s.items.push(it); s.totalCents += it.amountCents; g.totalCents += it.amountCents
    groups.set(g.id, g)
  }
  const desc = <T extends { totalCents: Cents }>(a: T, b: T) => b.totalCents - a.totalCents
  return [...groups.values()].map(g => ({ ...g, subs: g.subs.sort(desc) })).sort((a, b) => Number(a.id === PARCELAS) - Number(b.id === PARCELAS) || desc(a, b))
}

export const sumItems = (items: PlanItem[]): Cents => items.reduce((s, i) => s + i.amountCents, 0)

// entrada que é rendimento (juros, dividendo, JCP) não é resgate: não desconta do guardado
const isYield = (t: Txn) => t.operationType === 'RENDIMENTO_APLIC_FINANCEIRA' || /rendimento|dividend|jcp|juros s|provento/i.test(t.description)

/**
 * Guardado por categoria e mês: o que saiu para a categoria de guardado menos o que voltou dela (resgate), sem os rendimentos.
 * Destinos marcados como caixinha (reserva, ex. RDB do Nubank) ficam de fora: é o dinheiro do mês parado, não guardado.
 */
export function guardadoPorMes(txns: Txn[], cat: (t: Txn) => Category | null, isGuardado: (c: Category) => boolean, reservas: Set<string> = new Set()): Map<string, Map<Month, Cents>> {
  const out = new Map<string, Map<Month, Cents>>()
  for (const t of txns) {
    if (t.amountCents === 0 || (t.amountCents > 0 && isYield(t))) continue
    if (reservas.size && reservas.has(investDest(t.description).key)) continue
    const c = cat(t)
    if (!c || !isGuardado(c)) continue
    const m = out.get(c.id) ?? new Map<Month, Cents>()
    const k = monthOf(t.date)
    m.set(k, (m.get(k) ?? 0) - t.amountCents)
    out.set(c.id, m)
  }
  return out
}

/** Média dos `n` meses antes de `month` (para a meta automática) e o acumulado até o fim de `month` (para a barra do objetivo). */
export function guardadoStats(byMonth: Map<Month, Cents> | undefined, month: Month, n = 3): { monthCents: Cents; avgCents: Cents; totalCents: Cents } {
  const m = byMonth ?? new Map<Month, Cents>()
  let sum = 0
  for (let i = 1; i <= n; i++) sum += m.get(addMonths(month, -i)) ?? 0
  const totalCents = [...m].filter(([k]) => k <= month).reduce((s, [, v]) => s + v, 0)
  return { monthCents: m.get(month) ?? 0, avgCents: Math.max(0, Math.round(sum / n)), totalCents }
}
