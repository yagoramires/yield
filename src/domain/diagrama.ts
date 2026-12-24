import { normalizeTicker } from './ledger.ts'
import type { CorporateEvent } from './types.ts'

export interface Pergunta { id: string; criterio: string; texto: string }
export type Modelo = 'acoes' | 'fii'
export interface Perguntas { acoes: Pergunta[]; fii: Pergunta[] }
export type Respostas = Record<string, Record<string, boolean>>

const p = (id: string, criterio: string, texto: string): Pergunta => ({ id, criterio, texto })

// Ids são gravados junto das respostas: não renomear.
export const PERGUNTAS_PADRAO: Perguntas = {
  acoes: [
    p('acoes-rentabilidade', 'Rentabilidade', 'A empresa tem entregado retorno sobre o patrimônio de forma consistente nos últimos anos?'),
    p('acoes-crescimento', 'Crescimento do lucro', 'O lucro cresceu nos últimos cinco anos?'),
    p('acoes-dividendos', 'Dividendos', 'A empresa distribui dividendos com regularidade?'),
    p('acoes-divida', 'Dívida', 'O endividamento é baixo em relação à geração de caixa?'),
    p('acoes-lideranca', 'Liderança no setor', 'A empresa está entre as líderes do setor em que atua?'),
    p('acoes-tempo', 'Tempo de mercado', 'A empresa já passou por crises e tem um longo histórico de operação?'),
    p('acoes-governanca', 'Governança', 'A governança é boa, com transparência e respeito aos acionistas minoritários?'),
    p('acoes-estatal', 'Sem controle estatal', 'A empresa está livre de controle do governo?'),
    p('acoes-perene', 'Setor perene', 'O produto ou serviço deve continuar sendo necessário daqui a vinte anos?'),
    p('acoes-porte', 'Porte', 'É uma empresa grande, capaz de aguentar um período ruim?'),
  ],
  fii: [
    p('fii-vacancia', 'Vacância', 'A vacância é baixa e está sob controle?'),
    p('fii-diversificacao', 'Diversificação', 'A receita vem de vários imóveis ou inquilinos, sem depender de um só?'),
    p('fii-gestao', 'Gestão', 'A gestora tem bom histórico e explica suas decisões com clareza?'),
    p('fii-pvp', 'P/VP', 'A cota está sendo negociada perto ou abaixo do valor patrimonial?'),
    p('fii-liquidez', 'Liquidez', 'Dá para comprar e vender cotas com facilidade no dia a dia?'),
    p('fii-dividendos', 'Histórico de dividendos', 'Os rendimentos têm sido estáveis ou crescentes nos últimos anos?'),
    p('fii-localizacao', 'Localização', 'Os imóveis (ou as garantias) ficam em regiões com boa procura?'),
    p('fii-contrato', 'Tipo de contrato', 'Os contratos são longos e protegem a receita contra saídas repentinas?'),
  ],
}

export function modeloDe(assetType: string | null | undefined): Modelo | null {
  if (assetType === 'Ação' || assetType === 'BDR') return 'acoes'
  return assetType === 'FII' ? 'fii' : null
}

export function respostasDoTicker(ticker: string, r: Respostas, events: CorporateEvent[]): Record<string, boolean> {
  const porTicker = new Map(Object.entries(r).map(([t, resp]) => [normalizeTicker(t), resp]))
  // Aplica as renomeações em ordem de data; na colisão, a resposta do ticker novo ganha.
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    if (e.kind !== 'mudanca_ticker') continue
    const antigo = normalizeTicker(e.ticker), novo = normalizeTicker(e.newTicker)
    const resp = porTicker.get(antigo)
    if (!resp || antigo === novo) continue
    porTicker.set(novo, { ...resp, ...porTicker.get(novo) })
    porTicker.delete(antigo)
  }
  return porTicker.get(normalizeTicker(ticker)) ?? {}
}

export function notaDe(resp: Record<string, boolean>, perguntas: Pergunta[]): { nota: number | null; respondidas: number; total: number } {
  const dadas = perguntas.flatMap((q) => resp[q.id] ?? [])
  const nota = dadas.length ? dadas.reduce((s, sim) => s + (sim ? 1 : -1), 0) : null
  return { nota, respondidas: dadas.length, total: perguntas.length }
}
