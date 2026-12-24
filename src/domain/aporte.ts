import { BOLSA, carteiraClasses, carteiraItems } from '../pages/carteira/build'
import type { ClassKey } from './records.ts'
import type { Portfolio, PortfolioRow } from './portfolio'
import type { Cents } from './types'

export interface ItemDivisao { key: string; currentCents: Cents; weight: number }

export function dividirAporte(items: ItemDivisao[], amountCents: Cents): Map<string, Cents> {
  const result = new Map<string, Cents>()
  // o custo pode vir fracionado (bonificação credita fração) e BigInt só aceita inteiro
  const cents = items.map(i => ({ ...i, currentCents: Math.round(i.currentCents) }))
  // contas em BigInt para não perder centavo no float; peso fracionário (meta 12,5%) vira inteiro em milésimos
  const scaled = cents.map(i => ({ ...i, w: BigInt(Math.max(0, Math.round(i.weight * 1000))) }))
  const weights = scaled.reduce((s, i) => s + i.w, BigInt(0))
  if (amountCents <= 0 || weights === BigInt(0)) return result

  // peso 0 conta no patrimônio, mas tem alvo 0
  const total = BigInt(cents.reduce((s, i) => s + i.currentCents, amountCents))
  // falta × Σpesos: mesmas proporções, sem divisão
  const gaps = scaled
    .map(i => ({ key: i.key, gap: total * i.w - BigInt(i.currentCents) * weights }))
    .filter(g => g.gap > BigInt(0))
    .sort((a, b) => (a.gap === b.gap ? a.key.localeCompare(b.key) : a.gap > b.gap ? -1 : 1))
  const gapSum = gaps.reduce((s, g) => s + g.gap, BigInt(0))

  const shares = gaps.map(g => Number(BigInt(amountCents) * g.gap / gapSum))
  // o arredondamento deixa menos de 1 centavo por item: vai para as maiores faltas
  const rest = amountCents - shares.reduce((s, v) => s + v, 0)
  gaps.forEach((g, i) => {
    const value = shares[i] + (i < rest ? 1 : 0)
    if (value > 0) result.set(g.key, value)
  })
  return result
}

export type Elegibilidade = 'ok' | 'sem_nota' | 'nota_baixa' | 'sem_cotacao'
export interface SugestaoAtivo { ticker: string; valorCents: Cents; cotas: number | null; elegivel: Elegibilidade }
export interface SugestaoClasse {
  key: ClassKey; atualCents: Cents; depoisCents: Cents; pctAtual: number; pctDepois: number
  valorCents: Cents          // tudo o que foi para a classe (inclui a sobra das cotas)
  sobraCotasCents: Cents     // parte do valorCents que não vira cota inteira
  porCusto: boolean          // alguma posição entrou pelo custo
  ativos: SugestaoAtivo[]    // só nas classes da bolsa
}
export interface Sugestao { classes: SugestaoClasse[]; naoAlocado: { key: ClassKey | null; motivo: 'sem_posicao' | 'sem_elegivel' | 'sem_metas'; cents: Cents }[] }

/** Nível 2: divide o valor da classe entre os ativos; peso = nota, ou igual se ninguém tem nota (ETF sempre igual). */
function sugerirAtivos(cls: ClassKey, rows: PortfolioRow[], notas: Map<string, number | null>, amountCents: Cents): SugestaoAtivo[] {
  const comNota = cls !== 'ETF' && rows.some(r => notas.get(r.ticker) != null)
  const list = rows.map(r => {
    const nota = notas.get(r.ticker)
    const elegivel: Elegibilidade = !r.priceCents ? 'sem_cotacao' : !comNota ? 'ok' : nota == null ? 'sem_nota' : nota <= 0 ? 'nota_baixa' : 'ok'
    return { r, elegivel, weight: comNota ? nota ?? 0 : 1 }
  })
  const valores = dividirAporte(list.filter(a => a.elegivel === 'ok').map(a => ({ key: a.r.ticker, currentCents: a.r.valueCents!, weight: a.weight })), amountCents)
  return list.map(({ r, elegivel }) => {
    const valorCents = valores.get(r.ticker) ?? 0
    return { ticker: r.ticker, valorCents, cotas: elegivel === 'ok' ? Math.floor(valorCents / r.priceCents!) : null, elegivel }
  })
}

/** Divide o aporte entre as classes pelas metas e, na bolsa, entre os ativos. Nunca sugere venda. */
export function sugerirAporte(p: Portfolio, metas: Partial<Record<ClassKey, number>>, notas: Map<string, number | null>, amountCents: Cents): Sugestao {
  const bolsa = carteiraItems(p, []).flatMap(i => (i.kind === 'bolsa' ? [i] : []))
  const atual = new Map(carteiraClasses(p).map(c => [c.key, c.valueCents]))
  const porCusto = new Set<ClassKey>()
  const semCotacao = [
    ...bolsa.map(i => ({ cls: i.cls, valueCents: i.row.valueCents, costCents: i.row.costCents })),
    ...p.crypto.map(c => ({ cls: 'cripto' as const, ...c })),
    ...p.manual.map(m => ({ cls: m.assetClass, ...m })),
    ...p.rf.filter(h => !h.closed).map(h => ({ cls: 'renda_fixa' as const, valueCents: h.valueCents, costCents: h.appliedCents })),
  ].filter(i => i.valueCents === null)
  for (const { cls, costCents } of semCotacao) {
    porCusto.add(cls)
    atual.set(cls, atual.get(cls)! + (costCents ?? 0))
  }

  const keys = new Set([...atual.keys(), ...(Object.keys(metas) as ClassKey[]).filter(k => metas[k]! > 0)])
  const valores = dividirAporte([...keys].map(key => ({ key, currentCents: atual.get(key) ?? 0, weight: metas[key] ?? 0 })), amountCents)
  const naoAlocado: Sugestao['naoAlocado'] = []
  if (amountCents > 0 && !valores.size) naoAlocado.push({ key: null, motivo: 'sem_metas', cents: amountCents })
  for (const key of keys) {
    const cents = valores.get(key)
    if (cents && !atual.has(key)) naoAlocado.push({ key, motivo: 'sem_posicao', cents })
  }

  const classes = [...atual].map(([key, atualCents]) => {
    let valorCents = valores.get(key) ?? 0
    const rows = BOLSA.includes(key) ? bolsa.flatMap(i => (i.row.assetType === key && i.row.qty > 0 ? [i.row] : [])) : []
    const ativos = sugerirAtivos(key, rows, notas, valorCents)
    if (BOLSA.includes(key) && valorCents > 0 && !ativos.some(a => a.elegivel === 'ok')) {
      naoAlocado.push({ key, motivo: 'sem_elegivel', cents: valorCents })
      valorCents = 0
    }
    const sobraCotasCents = BOLSA.includes(key) ? ativos.reduce((s, a, i) => s - (a.cotas ?? 0) * (rows[i].priceCents ?? 0), valorCents) : 0
    return { key, atualCents, depoisCents: atualCents + valorCents, valorCents, sobraCotasCents, porCusto: porCusto.has(key), ativos }
  })

  const antes = classes.reduce((s, c) => s + c.atualCents, 0)
  const depois = classes.reduce((s, c) => s + c.depoisCents, 0) // o não alocado não entra na carteira
  return { classes: classes.map(c => ({ ...c, pctAtual: antes ? c.atualCents / antes : 0, pctDepois: depois ? c.depoisCents / depois : 0 })), naoAlocado }
}
