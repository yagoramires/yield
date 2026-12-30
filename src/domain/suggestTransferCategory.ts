import type { Txn } from './records'
import { normalizeDescription, shortName } from './gastos'

/** Destino de um lançamento para comparar com os anteriores: o nome da contraparte ("Nomad Pagamentos"), normalizado. */
export const destinationKey = (description: string): string => normalizeDescription(shortName(description)) || normalizeDescription(description)

/**
 * A categoria que a pessoa deu da última vez para o mesmo destino: o lançamento anterior (data menor, ou mesma data e outro id)
 * com a mesma contraparte e já categorizado por ela (`confirmed`: escolha à mão ou regra; o automático não conta).
 */
export function lastCategoryFor(txn: Txn, history: Txn[], confirmed: (t: Txn) => string | null): string | null {
  const key = destinationKey(txn.description)
  if (!key) return null
  let best: { date: string; id: string } | null = null
  for (const t of history) {
    if (t.id === txn.id || t.date > txn.date || destinationKey(t.description) !== key) continue
    const id = confirmed(t)
    if (id && (!best || t.date > best.date)) best = { date: t.date, id }
  }
  return best?.id ?? null
}

/**
 * Transferência para conta sua (corretora, caixinha, Pix pra Nomad) nunca vira Guardado sozinha: vai para a caixa de entrada
 * com esta sugestão em primeiro. É a última categoria usada para o mesmo destino (`last: true`, marcada "última");
 * sem histórico, a que o yield reconheceu (`auto`): Investimento para previdência e aplicação, Transferência para o resto.
 */
export function suggestTransferCategory(txn: Txn, history: Txn[], confirmed: (t: Txn) => string | null, auto: string): { categoryId: string; last: boolean } {
  const last = lastCategoryFor(txn, history, confirmed)
  return last ? { categoryId: last, last: true } : { categoryId: auto, last: false }
}
