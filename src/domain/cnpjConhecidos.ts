import type { Issuer } from './records.ts'

export interface IssuerConhecido extends Issuer { conferir: boolean }

// shortcut: CNPJs conferidos à mão (CVM/B3) dos ativos mais comuns; só completa quando a pessoa não cadastrou o ticker. Cresça a lista ou troque por uma fonte oficial se precisar.
// conferir = CNPJ ou código da ficha ainda não confirmado em fonte oficial (TRXF11: ISIN aparece com outro fundo na CVM; AUVP11: código 07-06 do ETF de ações).
const LISTA: [string, string, string, boolean?][] = [
  ['WEGE3', 'WEG S.A.', '84.429.695/0001-11'],
  ['BTCI11', 'BTG Pactual Crédito Imobiliário FII', '09.552.812/0001-14'],
  ['HGLG11', 'Pátria Log FII', '11.728.688/0001-47'],
  ['HGRE11', 'Pátria Escritórios FII', '09.072.017/0001-29'],
  ['HSML11', 'HSI Malls FII', '32.892.018/0001-31'],
  ['KNCR11', 'Kinea Rendimentos Imobiliários FII', '16.706.958/0001-32'],
  ['MCCI11', 'Mauá Capital Recebíveis Imobiliários FII', '23.648.935/0001-84'],
  ['MXRF11', 'Maxi Renda FII', '97.521.225/0001-25'],
  ['SNCI11', 'Suno Recebíveis Imobiliários FII', '41.076.710/0001-82'],
  ['XPLG11', 'XP Log FII', '26.502.794/0001-85'],
  ['XPML11', 'XP Malls FII', '28.757.546/0001-00'],
  ['AUPO11', 'BTG Pactual Teva AUVP ITBR Liquidez FI', '63.905.124/0001-36'],
  ['TRXF11', 'TRX Real Estate FII', '28.548.288/0001-52', true],
  ['AUVP11', 'BTG Pactual Teva AUVP Ações Fundamentos FI', '61.273.759/0001-32', true],
]
export const CNPJ_CONHECIDOS: ReadonlyMap<string, IssuerConhecido> = new Map(LISTA.map(([ticker, name, cnpj, conferir]) => [ticker, { ticker, name, cnpj, conferir: conferir ?? false }]))

/** O cadastro da pessoa manda; a lista conhecida só entra para o ticker que ela não cadastrou, e só com CNPJ confirmado (o "conferir" segue pendente). */
export const comConhecidos = (cadastro: Map<string, Issuer>): Map<string, Issuer> => new Map([...[...CNPJ_CONHECIDOS].filter(([, i]) => !i.conferir), ...cadastro])

