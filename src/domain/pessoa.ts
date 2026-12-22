import { custos, restanteVariaveis } from './orcamento'
import type { BudgetLine, Category, Txn } from './records'
import type { Cents, Month } from './types'

/** O resumo do mês no card de uma pessoa acompanhada: quanto sobra das metas por categoria e quais estouraram. */
export function personCard({ lines, txns, cat, goals, month, lastSync, fixed = new Set() }: {
  lines: BudgetLine[]; txns: Txn[]; cat: (t: Txn) => Category | null; goals: Map<string, Cents>; month: Month; lastSync: string | null; fixed?: Set<string>
}): { sobraCents: Cents | null; estouradas: string[]; lastSync: string | null } {
  const v = custos(lines, txns, cat, month, goals, fixed)
  const withGoal = v.variaveis.filter(r => r.goalCents !== null && r.categoryId !== null)
  return {
    sobraCents: restanteVariaveis(v),
    estouradas: withGoal.filter(r => r.realCents > r.goalCents!).map(r => r.categoryId!),
    lastSync,
  }
}
