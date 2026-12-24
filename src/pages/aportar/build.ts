import { modeloDe, notaDe, respostasDoTicker } from '../../domain/diagrama'
import type { Portfolio } from '../../domain/portfolio'
import type { Cents } from '../../domain/types'
import type { Dataset } from '../../db/repo'
import type { ClassKey } from '../carteira/build'
import { parseMoney } from '../notas/build'

/** Nota de cada ativo da bolsa pelo questionário; ETF (e o que não tem modelo) fica null. */
export function notasDaCarteira(p: Portfolio, d: Pick<Dataset, 'perguntas' | 'respostas' | 'events'>): Map<string, number | null> {
  return new Map(p.rows.map(r => {
    const modelo = modeloDe(r.assetType)
    return [r.ticker, modelo ? notaDe(respostasDoTicker(r.ticker, d.respostas, d.events), d.perguntas[modelo]).nota : null]
  }))
}

export function validarAporte(texto: string): Cents {
  return parseMoney(texto.replace('R$', '').trim(), 'Aporte')
}

/** Lê os campos de % das metas. Campo vazio é classe sem meta; 0 ou fora de 0..100 não vira meta. */
export function lerMetas(draft: Partial<Record<ClassKey, string>>, rows: ClassKey[]): { metas: Partial<Record<ClassKey, number>>; soma: number; invalida: boolean; avisoSoma: boolean } {
  const filled = rows.filter(k => draft[k]?.trim()).map(k => [k, Number(draft[k]!.trim().replace(',', '.'))] as const)
  const valid = filled.filter(([, v]) => v > 0 && v <= 100)
  const soma = valid.reduce((s, [, v]) => s + v, 0)
  return {
    metas: Object.fromEntries(valid), soma,
    invalida: filled.some(([, v]) => !(v >= 0 && v <= 100)),
    // 1e-9: o erro de ponto flutuante não dispara o aviso em 99,99
    avisoSoma: valid.length > 0 && Math.abs(soma - 100) > 0.01 + 1e-9,
  }
}

/** Meta sem posição vira "não alocado"; posição sem meta não recebe mais aporte. */
export function avisosPerfil(metas: Partial<Record<ClassKey, number>>, classes: ClassKey[]): { semPosicao: ClassKey[]; semMeta: ClassKey[] } {
  return {
    semPosicao: (Object.keys(metas) as ClassKey[]).filter(k => metas[k]! > 0 && !classes.includes(k)),
    semMeta: classes.filter(k => !metas[k]),
  }
}
