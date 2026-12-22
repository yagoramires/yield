import { custos } from './orcamento'
import type { BudgetLine, Category, Txn } from './records'
import type { Cents, Month } from './types'

/** O resumo do mês no card de uma pessoa acompanhada: quanto sobra das metas por categoria e quais estouraram. */
export function personCard({ lines, txns, cat, goals, month, lastSync }: {
  lines: BudgetLine[]; txns: Txn[]; cat: (t: Txn) => Category | null; goals: Map<string, Cents>; month: Month; lastSync: string | null
}): { sobraCents: Cents | null; estouradas: string[]; lastSync: string | null } {
  // sem categorias fixas: toda categoria com meta cai nos variáveis
  const withGoal = custos(lines, txns, cat, month, goals, new Set()).variaveis.filter(r => r.goalCents !== null && r.categoryId !== null)
  return {
    sobraCents: withGoal.length ? withGoal.reduce((s, r) => s + r.goalCents! - r.realCents, 0) : null,
    estouradas: withGoal.filter(r => r.realCents > r.goalCents!).map(r => r.categoryId!),
    lastSync,
  }
}
