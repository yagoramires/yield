import type { VarRow } from './orcamento.ts'
import type { PlanBloco, PlanItem } from './planoAuto.ts'
import type { Cents } from './types.ts'

export const POTES = ['custos_fixos', 'conforto', 'metas', 'prazeres', 'liberdade', 'conhecimento'] as const
export type Pote = typeof POTES[number]
export const POTE_LABEL: Record<Pote, string> = {
  custos_fixos: 'Custos fixos', conforto: 'Conforto', metas: 'Metas', prazeres: 'Prazeres', liberdade: 'Liberdade financeira', conhecimento: 'Conhecimento',
}
export type BlocoGasto = Exclude<PlanBloco, 'entrada'>
export interface LinhaPlano { bloco: BlocoGasto; categoryId: string | null; plannedCents: Cents; realCents: Cents }

/** As linhas do mês no mesmo recorte dos cards do Início: cada real uma vez só. */
export function linhasDoPlano(i: {
  fixos: PlanItem[]; variaveis: PlanItem[]; guardado: PlanItem[]
  pagoCents(it: PlanItem): Cents // o que o lançamento que pagou o item fixo saiu (positivo); 0 se não pagou
  fixasForaDoPlano: VarRow[] // custos().fixas
  varRows: VarRow[] // as linhas de variáveis que o Início soma
  guardadoMes: Map<string, Cents> // categoria guardada → monthCents
}): LinhaPlano[] {
  const linha = (bloco: BlocoGasto, categoryId: string | null, plannedCents: Cents, realCents: Cents): LinhaPlano => ({ bloco, categoryId, plannedCents, realCents })
  return [
    ...i.fixos.map(it => linha('fixo', it.categoryId, it.amountCents, i.pagoCents(it))),
    ...i.variaveis.map(it => linha('variavel', it.categoryId, it.amountCents, 0)),
    ...i.guardado.map(it => linha('guardado', it.categoryId, it.amountCents, 0)),
    ...i.fixasForaDoPlano.map(r => linha('fixo', r.categoryId, 0, r.realCents)),
    ...i.varRows.map(r => linha('variavel', r.categoryId, 0, r.realCents)),
    ...[...i.guardadoMes].map(([id, cents]) => linha('guardado', id, 0, cents)),
  ]
}

const PADRAO: Record<BlocoGasto, Pote | null> = { fixo: 'custos_fixos', guardado: 'liberdade', variavel: null }

/** Pote da categoria: a atribuição dela, a da categoria-pai, ou o padrão do bloco. */
export function poteDe(categoryId: string | null, bloco: BlocoGasto, cats: { id: string; parentId: string | null }[], potes: Record<string, Pote>): Pote | null {
  const parentId = cats.find(c => c.id === categoryId)?.parentId
  return (categoryId && potes[categoryId]) || (parentId && potes[parentId]) || PADRAO[bloco]
}

export interface LinhaPote { pote: Pote | null /* null = sem pote */; planejadoCents: Cents | null; realizadoCents: Cents }

/** Na ordem de POTES, "sem pote" por último; pote sem planejado nem realizado fica de fora. */
export function potesDoMes(linhas: LinhaPlano[], cats: { id: string; parentId: string | null }[], potes: Record<string, Pote>): LinhaPote[] {
  const comPote = linhas.map(l => ({ ...l, pote: poteDe(l.categoryId, l.bloco, cats, potes) }))
  return [...POTES, null].flatMap(pote => {
    const doPote = comPote.filter(l => l.pote === pote)
    const planejadoCents = doPote.reduce((s, l) => s + l.plannedCents, 0) || null
    const realizadoCents = doPote.reduce((s, l) => s + l.realCents, 0)
    return planejadoCents === null && realizadoCents === 0 ? [] : [{ pote, planejadoCents, realizadoCents }]
  })
}
