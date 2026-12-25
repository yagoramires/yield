import type { Cents } from './types.ts'

export const TAXA_PADRAO = 0.10, META_PADRAO_CENTS = 100_000_000, LIMITE_MESES = 1200

export type ResultadoProjecao =
  | { tipo: 'atingida' } | { tipo: 'chega'; meses: number } | { tipo: 'limite' } | { tipo: 'nunca' }

/** Juros compostos mensais (taxa anual efetiva) com aporte no fim do mês; a série vai até o fim do ano da chegada. */
export function projecao(i: { inicialCents: Cents; aporteCents: Cents; taxaAnual: number; metaCents: Cents }): { resultado: ResultadoProjecao; serie: { ano: number; cents: Cents }[] } {
  const serie = [{ ano: 0, cents: i.inicialCents }]
  if (i.inicialCents >= i.metaCents) return { resultado: { tipo: 'atingida' }, serie }
  if (i.aporteCents === 0 && (i.taxaAnual <= 0 || i.inicialCents <= 0)) return { resultado: { tipo: 'nunca' }, serie }
  const taxaMensal = (1 + i.taxaAnual) ** (1 / 12) - 1
  let valor = i.inicialCents
  let meses = 0
  for (let m = 1; m <= LIMITE_MESES; m++) {
    valor = valor * (1 + taxaMensal) + i.aporteCents
    if (!meses && Math.round(valor) >= i.metaCents) meses = m
    if (m % 12 === 0) {
      serie.push({ ano: m / 12, cents: Math.round(valor) })
      if (meses) break
    }
  }
  return { resultado: meses ? { tipo: 'chega', meses } : { tipo: 'limite' }, serie }
}

/** Inflação média ao ano pelos percentuais mensais (compostos); null com menos de 12 meses. */
export function inflacaoAnual(mensal: number[]): number | null {
  if (mensal.length < 12) return null
  return mensal.reduce((f, v) => f * (1 + v / 100), 1) ** (12 / mensal.length) - 1
}

/** Rendimento acima da inflação. Com ela, a projeção sai em dinheiro de hoje e o aporte constante quer dizer aporte que sobe com a inflação. */
export const taxaReal = (taxaAnual: number, inflacao: number) => (1 + taxaAnual) / (1 + inflacao) - 1

/** Aporte mensal médio pela série acumulada (mais antigo primeiro, um ponto por mês), nos últimos 12 meses ou desde o começo. */
export function aporteMedio(acumulado: Cents[]): Cents {
  const s = acumulado.slice(-13)
  const primeiro = s.findIndex(v => v > 0)
  if (primeiro < 0) return 0
  const inicio = Math.max(0, primeiro - 1)
  const meses = s.length - 1 - inicio
  return meses < 1 ? 0 : Math.max(0, Math.round((s[s.length - 1] - s[inicio]) / meses))
}
