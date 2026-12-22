import type { Cents } from './types'

/** Cor da barra de uma categoria: verde até 79% da meta, amarelo de 80% a 100%, vermelho acima; meta zerada com gasto é vermelho. */
export function budgetTone(realCents: Cents, goalCents: Cents): 'verde' | 'amarelo' | 'vermelho' {
  if (goalCents <= 0) return realCents > 0 ? 'vermelho' : 'verde' // 0 de 0: verde
  if (realCents > goalCents) return 'vermelho'
  return realCents * 100 >= goalCents * 80 ? 'amarelo' : 'verde'
}
