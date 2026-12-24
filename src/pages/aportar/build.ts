import { modeloDe, notaDe, respostasDoTicker, type Modelo, type Pergunta, type Respostas } from '../../domain/diagrama'
import type { Portfolio } from '../../domain/portfolio'
import { normalizeTicker } from '../../domain/ledger'
import type { Cents, CorporateEvent } from '../../domain/types'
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

/** Respostas a gravar: o conjunto editado (já mesclado) vai para o ticker atual e as chaves antigas dele saem, senão a resposta pulada voltaria na leitura. */
export function aplicarRespostas(todas: Respostas, ticker: string, editadas: Record<string, boolean>, events: CorporateEvent[]): Respostas {
  // a chave é deste ativo se a leitura a alcança a partir do ticker atual
  const outras: Respostas = Object.fromEntries(Object.entries(todas).filter(([k]) => !Object.keys(respostasDoTicker(ticker, { [k]: { x: true } }, events)).length))
  return Object.keys(editadas).length ? { ...outras, [normalizeTicker(ticker)]: editadas } : outras
}

export function validarAporte(texto: string): Cents {
  return parseMoney(texto.replace('R$', '').trim(), 'Aporte')
}

export function validarPergunta(i: { criterio: string; texto: string }): { criterio: string; texto: string } {
  const criterio = i.criterio.trim(), texto = i.texto.trim()
  if (!criterio) throw new Error('Informe o critério.')
  if (criterio.length > 24) throw new Error('O critério tem no máximo 24 caracteres.')
  if (!texto) throw new Error('Escreva a pergunta.')
  return { criterio, texto }
}

export function novaPerguntaId(modelo: Modelo, existentes: Pergunta[]): string {
  // Parte do relógio: id de pergunta removida não volta, senão a nova herdaria as respostas dela.
  let n = Date.now()
  while (existentes.some(q => q.id === `${modelo}-${n}`)) n++
  return `${modelo}-${n}`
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
