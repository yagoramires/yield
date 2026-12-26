import { describe, expect, it } from 'vitest'
import { defaultMonth } from './orcamento'
import type { BudgetLine, Category, IncomeSource, Txn } from './records'
import { DEFAULT_PJ } from '../db/orcamentoRepo'
import type { Subscription } from './assinaturas'
import { averageByCategory, blocoOf, copyLines, outrasEntradas, custos, goalsAt, goalsFor, investDest, investido, missingSources, monthSummary, nextMonthLines, withSources, pjNet, sourceNet, cltNet, cltTabelaAno, inssEmpregado, irrfMensal } from './orcamento'
import { suggestForMonth } from './sugestoes'

const line = (o: Partial<BudgetLine>): BudgetLine => ({ id: 'l', month: '2026-03', kind: 'saida', name: 'Item', amountCents: 1000, recurring: true, position: 0, categoryId: null, installmentCurrent: null, installmentTotal: null, sourceId: null, grupo: null, sourceKey: 'k', ...o })
const src = (o: Partial<IncomeSource> = {}): IncomeSource => ({ id: 's1', name: 'F', kind: 'pj', grossCents: 1_000_000, ...DEFAULT_PJ, contabilidadeCents: 30_000, netCents: null, dependents: 0, sourceKey: null, ...o })
const cat = (id: string, countsAsSpending = true): Category => ({ id, name: id, countsAsSpending, builtin: true, icon: null, color: null })
const cats: Record<string, Category> = { mercado: cat('mercado'), fatura: cat('pagamento-de-fatura', false) }
const txn = (o: Partial<Txn> & { cat?: string }): Txn => ({ id: 't', accountId: 'c1', date: '2026-03-10', description: 'LOJA', amountCents: -1000, pending: false, installment: null, operationType: null, fingerprint: 'fp', sourceKey: 's', ...o })
const catOf = (t: Txn) => cats[t.description] ?? null

describe('pjNet', () => {
  it('divide o bruto e fecha o líquido', () => {
    expect(pjNet(1_000_000, { ...DEFAULT_PJ, contabilidadeCents: 30_000 })).toEqual({ grossCents: 1_000_000, proLaboreCents: 280_000, irpjCents: 60_000, inssCents: 30_800, contabilidadeCents: 30_000, outrosCents: 0, dasCents: 0, netCents: 879_200 })
  })
  it('bruto ímpar fecha em centavos', () => {
    const b = pjNet(333_333, { ...DEFAULT_PJ, contabilidadeCents: 12_345, outrosCents: 99 })
    expect(b.irpjCents + b.inssCents + b.contabilidadeCents + b.outrosCents + b.netCents).toBe(333_333)
    expect(b.proLaboreCents).toBe(Math.round(333_333 * 0.28))
    expect(b.inssCents).toBe(Math.round(b.proLaboreCents * 0.11))
  })
})

describe('sourceNet', () => {
  it('pj usa pjNet; fixo usa o líquido informado', () => {
    expect(sourceNet(src())).toBe(879_200)
    expect(sourceNet(src({ kind: 'fixo', grossCents: null, netCents: 400_000 }))).toBe(400_000)
  })
  it('MEI: bruto menos o DAS fixo do mês e os outros descontos, sem pró-labore nem INSS', () => {
    const mei = src({ kind: 'mei', grossCents: 500_000, proLaborePct: 0, irpjPct: 0, inssPct: 0, contabilidadeCents: 0, outrosCents: 1_000, dasCents: 7_600 })
    expect(sourceNet(mei)).toBe(491_400)
    expect(pjNet(500_000, mei)).toMatchObject({ proLaboreCents: 0, inssCents: 0, dasCents: 7_600, netCents: 491_400 })
  })
})

describe('conta fixa paga por Pix, boleto ou débito automático', () => {
  const pays = (l: Partial<BudgetLine>, t: Partial<Txn>, c: Category | null = null) =>
    custos([line({ grupo: 'fixo', categoryId: 'contas', sourceKey: null, amountCents: 12000, ...l })], [txn(t)], () => c, '2026-03', new Map(), new Set(['contas', 'moradia'])).paid.size === 1
  const claro = { name: 'Débito Automático - Claro', sourceKey: 'sub:c1|debito automatico claro@2026-03' }
  const pix = 'Transferência enviada pelo Pix|'
  it('a assinatura que mudou de forma de pagamento está paga', () => {
    expect(pays(claro, { description: `${pix}CLARO S A`, amountCents: -12000 })).toBe(true)
    expect(pays(claro, { description: 'Pagamento de boleto efetuado|CLARO', amountCents: -12500 }, cat('contas'))).toBe(true)
  })
  it('a conta à mão vale com outro valor, outra categoria ou o nome de cobrança da operadora', () => {
    expect(pays({ name: 'Net' }, { description: `${pix}NET SERVICOS`, amountCents: -13200 })).toBe(true)
    expect(pays({ name: 'Net', categoryId: null }, { description: 'Débito automático - CLARO', amountCents: -12000 }, cat('contas'))).toBe(true)
    expect(pays({ name: 'Vivo', categoryId: 'moradia' }, { description: 'TELEFONICA BRASIL S A', amountCents: -13000 }, cat('contas'))).toBe(true)
  })
  it('outra pessoa, valor distante, transferência sua e outra compra na loja da assinatura não pagam', () => {
    expect(pays(claro, { description: `${pix}CLARA SOUZA`, amountCents: -12000 })).toBe(false)
    expect(pays({ name: 'Net' }, { description: `${pix}NET SERVICOS`, amountCents: -30000 })).toBe(false)
    expect(pays({ name: 'Net' }, { description: 'NET', amountCents: -12000 }, cat('transferencia', false))).toBe(false)
    expect(pays({ name: 'Apple', sourceKey: 'sub:c1|apple@2026-03' }, { description: 'APPLE COM BILL', amountCents: -16000 }, cat('contas'))).toBe(false)
  })
})

describe('monthSummary', () => {
  it('soma entradas, saídas e saldo', () => {
    expect(monthSummary([line({ kind: 'entrada', amountCents: 5000 }), line({ amountCents: 1200 }), line({ amountCents: 300 })])).toEqual({ entradasCents: 5000, saidasCents: 1500, saldoCents: 3500 })
  })
})

describe('nextMonthLines', () => {
  it('só recorrentes; parcela avança; última sai; sourceKey nulo; posição mantida', () => {
    const out = nextMonthLines([
      line({ name: 'a', position: 0, installmentCurrent: 4, installmentTotal: 5 }),
      line({ name: 'b', position: 1, installmentCurrent: 5, installmentTotal: 5 }),
      line({ name: 'c', position: 2, recurring: false }),
      line({ name: 'd', position: 3 }),
    ], [])
    expect(out.map(l => [l.name, l.position, l.installmentCurrent, l.sourceKey])).toEqual([['a', 0, 5, null], ['d', 3, null, null]])
    expect(out[0]).not.toHaveProperty('id')
    expect(out[0]).not.toHaveProperty('month')
  })
  it('linha ligada a fonte recalcula pela fonte atual', () => {
    const l = line({ kind: 'entrada', sourceId: 's1', amountCents: 1 })
    expect(nextMonthLines([l], [src()])[0]).toMatchObject({ amountCents: 879_200, sourceId: 's1' })
    expect(nextMonthLines([l], [src({ irpjPct: 10 })])[0].amountCents).toBe(sourceNet(src({ irpjPct: 10 })))
    expect(nextMonthLines([l], [src({ kind: 'fixo', netCents: 123 })])[0].amountCents).toBe(123)
  })
  it('fonte que sumiu: mantém o valor e solta o vínculo', () => {
    const l = line({ kind: 'entrada', sourceId: 'x', amountCents: 555 })
    expect(nextMonthLines([l], [src()])[0]).toMatchObject({ amountCents: 555, sourceId: null })
  })
  it('chave de sugestão vai junto com o mês novo; chave da planilha vira nula', () => {
    const out = nextMonthLines([line({ sourceKey: 'sub:c1|netflix@2026-03' }), line({ sourceKey: 'parc:c1|loja|10|100@2026-03' }), line({ sourceKey: 'planilha:2026-03:3' })], [])
    expect(out.map(l => l.sourceKey)).toEqual(['sub:c1|netflix@2026-04', 'parc:c1|loja|10|100@2026-04', null])
  })
  it('assinatura copiada esconde a sugestão no mês novo', () => {
    const s: Subscription = { merchantKey: 'c1|netflix', name: 'NETFLIX', accountId: 'c1', categoryId: null, period: 'mensal', amountCents: 3990, monthlyCents: 3990, yearlyCents: 47880, lastDate: '2026-03-05', nextDate: '2026-04-05', active: true, canceledAt: null, charges: 3, previousAmountCents: null, lastCents: 3990, informed: false }
    const [copied] = nextMonthLines([line({ sourceKey: suggestForMonth('2026-03', [s], [], () => null, [], [])[0].key })], [])
    expect(suggestForMonth('2026-04', [s], [], () => null, [{ ...copied, id: 'n', month: '2026-04' }], [])).toEqual([])
  })
  it('parcela 4/10 aceita vira 5/10 no mês seguinte e esconde a sugestão 5/10', () => {
    const t = [txn({ date: '2026-02-10', description: 'LOJA X', amountCents: -10000, installment: '3/10' })]
    const [sug] = suggestForMonth('2026-03', [], t, () => null, [], [])
    expect(sug.installmentCurrent).toBe(4)
    const [copied] = nextMonthLines([line({ sourceKey: sug.key, installmentCurrent: 4, installmentTotal: 10 })], [])
    expect(copied.installmentCurrent).toBe(5)
    expect(suggestForMonth('2026-04', [], t, () => null, [{ ...copied, id: 'n', month: '2026-04' }], [])).toEqual([])
    expect(suggestForMonth('2026-04', [], t, () => null, [], [])[0].installmentCurrent).toBe(5)
  })
})

describe('copyLines', () => {
  it('copiar de 3 meses antes avança a parcela 3 vezes e larga as que já acabaram', () => {
    const out = copyLines([
      line({ name: 'a', installmentCurrent: 2, installmentTotal: 10, sourceKey: 'parc:k@2026-03' }),
      line({ name: 'b', installmentCurrent: 8, installmentTotal: 10 }),
      line({ name: 'c' }),
      line({ name: 'carro', installmentCurrent: 7, installmentTotal: 48, sourceKey: 'bem:b1@2026-03' }), // parcela de um bem leva a chave junto
    ], [], '2026-06')
    expect(out.map(l => [l.name, l.installmentCurrent, l.sourceKey])).toEqual([['a', 5, 'parc:k@2026-06'], ['c', null, null], ['carro', 10, 'bem:b1@2026-06']])
  })
})

describe('CLT 2026', () => {
  it('INSS progressivo por faixa, centavo truncado, e limitado ao teto', () => {
    expect(inssEmpregado(150000)).toBe(11250) // só a 1ª faixa: 7,5%
    expect(inssEmpregado(300000)).toBe(24859) // 121,575 + 115,3656 + 11,6592 = 248,5998
    expect(inssEmpregado(1000000)).toBe(98809) // acima do teto de 8.475,55 paga o máximo
  })
  it('IRRF bate com os exemplos da Receita para a Lei 15.270/2025', () => {
    expect(irrfMensal(303600, 25773, 0)).toBe(0) // desconto simplificado, 1ª faixa
    expect(irrfMensal(400000, 37341, 0)).toBe(0) // até 5 mil: redução zera
    expect(irrfMensal(500000, 50960, 0)).toBe(0)
    expect(irrfMensal(600000, 64960, 0)).toBe(38288) // 562,63 − 179,75
    expect(irrfMensal(800000, 80000, 0)).toBe(Math.round((800000 - 80000) * 0.275 - 90873)) // acima de 7.350 sem redução
  })
  it('dependentes entram nas deduções legais quando passam do desconto simplificado', () => {
    expect(irrfMensal(800000, 80000, 2)).toBe(Math.round((800000 - 80000 - 2 * 18959) * 0.275 - 90873))
  })
  it('líquido = bruto − INSS − IRRF − outros descontos; FGTS 8% é só informativo', () => {
    const b = cltNet(600000, 0, 15000)
    expect(b.inssCents).toBe(inssEmpregado(600000))
    expect(b.irrfCents).toBe(irrfMensal(600000, b.inssCents, 0))
    expect(b.netCents).toBe(600000 - b.inssCents - b.irrfCents - 15000)
    expect(b.fgtsCents).toBe(48000)
  })
})

describe('tabelas CLT por ano', () => {
  it('ano com tabela usa a dele; ano sem tabela usa a mais recente conhecida', () => {
    expect(cltTabelaAno(2026)).toBe(2026)
    expect(cltTabelaAno(2027)).toBe(2026)
    expect(cltTabelaAno(2024)).toBe(2026) // não há tabela mais antiga no app
  })
  it('o ano escolhe a tabela no cálculo', () => {
    expect(inssEmpregado(300000, 2027)).toBe(inssEmpregado(300000, 2026))
    expect(cltNet(600000, 0, 0, 2030)).toEqual(cltNet(600000, 0, 0, 2026))
  })
  it('sourceNet de CLT usa o ano do mês informado', () => {
    const s = src({ kind: 'clt', grossCents: 600000 })
    expect(sourceNet(s, '2027-03')).toBe(cltNet(600000, 0, 0, 2026).netCents)
  })
})

describe('blocos', () => {
  it('n/total é parcela; sem grupo (linha antiga) é custo fixo', () => {
    expect([line({ installmentCurrent: 2, installmentTotal: 5, grupo: 'variavel' }), line({ grupo: 'meta' }), line({})].map(blocoOf)).toEqual(['parcela', 'meta', 'fixo'])
  })
})

describe('fontes de renda no mês', () => {
  it('falta a fonte sem entrada ligada; mês novo nasce com ela pelo líquido do mês, depois das copiadas', () => {
    const a = src(), b = src({ id: 's2', name: 'G', kind: 'fixo', netCents: 50_000 })
    const lines = [line({ kind: 'entrada', sourceId: 's1' }), line({ sourceId: 's2' /* saída não conta */ })]
    expect(missingSources(lines, [a, b]).map(s => s.id)).toEqual(['s2'])
    const out = withSources([{ ...line({}), id: undefined, month: undefined }].map(({ id: _i, month: _m, ...l }) => l), [a, b], '2026-04')
    expect(out.map(l => [l.kind, l.name, l.amountCents, l.sourceId, l.position])).toEqual([['saida', 'Item', 1000, null, 0], ['entrada', 'F', sourceNet(a, '2026-04'), 's1', 1], ['entrada', 'G', 50_000, 's2', 2]])
  })
  it('fonte com líquido zerado não entra sozinha', () => {
    expect(withSources([], [src({ kind: 'fixo', netCents: 0 })], '2026-04')).toEqual([])
  })
})

describe('metas', () => {
  it('vale do mês dela em diante; mudar depois não reescreve o passado; null desliga', () => {
    const goals = [
      { month: '2026-01', key: 'cat:mercado', amountCents: 100 },
      { month: '2026-03', key: 'cat:mercado', amountCents: 150 },
      { month: '2026-02', key: 'investir', amountCents: 500 },
      { month: '2026-04', key: 'investir', amountCents: null },
    ]
    expect([...goalsAt(goals, '2026-01')]).toEqual([['cat:mercado', 100]])
    expect(Object.fromEntries(goalsAt(goals, '2026-02'))).toEqual({ 'cat:mercado': 100, investir: 500 })
    expect(Object.fromEntries(goalsAt(goals, '2026-09'))).toEqual({ 'cat:mercado': 150 })
  })
})

describe('custos', () => {
  it('gasto do mês por categoria, sem parcela, assinatura aceita nem conta fixa paga pelo banco; meta da categoria aparece mesmo sem gasto', () => {
    const lines = [
      line({ id: 's', amountCents: 5000, sourceKey: 'sub:c1|mercado@2026-03' }),
      line({ id: 'f', name: 'Aluguel', amountCents: 100_000, categoryId: 'mercado', grupo: 'fixo' }),
      line({ id: 'm', name: 'Feira em dinheiro', amountCents: 2000, grupo: 'variavel' }),
      line({ id: 'p', sourceKey: 'parc:c2|mercado|10|300@2026-03', installmentCurrent: 4, installmentTotal: 10, amountCents: 300 }),
      line({ id: 'd', name: 'Diarista', amountCents: 20_000, categoryId: 'mercado', grupo: 'fixo' }),
    ]
    const txns = [
      txn({ id: '1', description: 'mercado', amountCents: -5000 }), // assinatura c1|mercado
      txn({ id: '2', accountId: 'c2', description: 'mercado', amountCents: -300, installment: '4/10' }),
      txn({ id: '3', accountId: 'c2', description: 'mercado', amountCents: -101_000 }), // a conta fixa (1% de diferença)
      txn({ id: '4', accountId: 'c2', description: 'mercado', amountCents: -700 }),
      txn({ id: '6', accountId: 'c2', description: 'PIX MARIA', amountCents: -20_000 }), // sem categoria: a diarista paga por Pix
      txn({ id: '7', accountId: 'c2', description: 'sem categoria', amountCents: -50, installment: '1/2' }), // parcela fora do plano conta
      txn({ id: '5', accountId: 'c2', description: 'mercado', amountCents: -900, date: '2026-04-01' }),
    ]
    const r = custos(lines, txns, catOf, '2026-03', new Map([['cat:mercado', 1000], ['cat:lazer', 400]]), new Set())
    expect(r.variaveis.map(({ txns, ...x }) => ({ ...x, txns: txns.map(t => t.id) }))).toEqual([
      { categoryId: 'mercado', realCents: 700, goalCents: 1000, txns: ['4'] }, { categoryId: null, realCents: 50, goalCents: null, txns: ['7'] }, { categoryId: 'lazer', realCents: 0, goalCents: 400, txns: [] },
    ])
    expect([r.manual.map(l => l.id), r.realCents, r.goalCents]).toEqual([['m'], 2750, null])
    expect(custos([], txns, catOf, '2026-03', new Map([['cat:mercado', 1000], ['variaveis', 5000]]), new Set()).goalCents).toBe(5000)
    // quem pagou cada linha: a assinatura pelo comerciante, a parcela pela chave, a conta fixa pelo valor (a diarista, por Pix)
    expect(Object.fromEntries([...r.paid].map(([l, t]) => [l, t.id]))).toEqual({ s: '1', p: '2', f: '3', d: '6' })
  })
  it('a cobrança que a detecção ligou à assinatura paga a linha, mesmo com o nome diferente no cartão', () => {
    const lines = [line({ id: 's', amountCents: 5000, sourceKey: 'sub:c1|pet@2026-03' })], txns = [txn({ id: 'p', description: 'PETSAO PAULO', amountCents: -5000 })]
    const paid = (subs: Subscription[]) => [...custos(lines, txns, catOf, '2026-03', new Map(), new Set(), subs).paid.keys()]
    expect(paid([{ merchantKey: 'c1|pet', chargeId: 'p' } as Subscription])).toEqual(['s'])
    expect(paid([])).toEqual([])
  })
  it('conta fixa que mudou de valor paga a linha dela, e o resto da categoria fica fora do plano; fatura não se paga com Pix sem categoria; assinatura não leva outras compras', () => {
    const lines = [line({ id: 'luz', amountCents: 20_000, categoryId: 'mercado', grupo: 'fixo' }), line({ id: 'fat', amountCents: 3000, categoryId: 'pagamento-de-fatura', grupo: 'fixo' }), line({ id: 's', amountCents: 3000, sourceKey: 'sub:c1|loja@2026-03' })]
    const txns = [txn({ id: '0', description: 'mercado', amountCents: -4000 }), txn({ id: '1', description: 'mercado', amountCents: -26_000 }), txn({ id: '2', description: 'PIX', amountCents: -3000 }), txn({ id: '3', description: 'LOJA', amountCents: -3000 }), txn({ id: '4', description: 'LOJA', amountCents: -40_000 })]
    const r = custos(lines, txns, catOf, '2026-03', new Map(), new Set(['mercado']))
    expect(r.fixas.map(x => [x.categoryId, x.realCents])).toEqual([['mercado', 4000]])
    expect(Object.fromEntries([...r.paid].map(([l, t]) => [l, t.id]))).toEqual({ s: '3', luz: '1' })
    expect(r.realCents).toBe(43_000) // o Pix de 30 e a compra de 400 na loja da assinatura contam
  })
  it('luz e água na mesma categoria: cada conta fica com o valor mais parecido, mesmo fora da ordem da lista', () => {
    const lines = [line({ id: 'luz', amountCents: 20_000, categoryId: 'mercado', grupo: 'fixo' }), line({ id: 'agua', amountCents: 10_000, categoryId: 'mercado', grupo: 'fixo' })]
    const pays = (...cents: number[]) => Object.fromEntries([...custos(lines, cents.map((c, i) => txn({ id: `t${i}`, description: 'mercado', amountCents: -c })), catOf, '2026-03', new Map(), new Set(['mercado'])).paid].map(([l, t]) => [l, -t.amountCents]))
    expect(pays(10_600)).toEqual({ agua: 10_600 })
    expect(pays(14_000, 27_000)).toEqual({ luz: 27_000, agua: 14_000 })
  })
  it('segunda compra igual no mês é gasto; outra parcela da mesma compra não', () => {
    const lines = [line({ id: 's', amountCents: 1000, sourceKey: 'sub:c1|loja@2026-03' }), line({ id: 'p', amountCents: 300, sourceKey: 'parc:c1|sofa|3|300@2026-03', installmentCurrent: 1, installmentTotal: 3 })]
    const p = (id: string, installment: string) => txn({ id, description: 'SOFA', amountCents: -300, installment })
    const r = custos(lines, [txn({ id: 'a', description: 'LOJA', amountCents: -1000 }), txn({ id: 'b', description: 'LOJA', amountCents: -1100 }), p('c', '1/3'), p('d', '2/3'), p('e', '1/3')], catOf, '2026-03', new Map(), new Set())
    expect([r.realCents, [...r.paid.keys()].sort()]).toEqual([1400, ['p', 's']]) // o 2º da loja e a 2ª compra do sofá
  })
  it('categoria fixa sai dos variáveis e vai para os fixos (o que saiu fora do plano)', () => {
    const txns = [txn({ id: 'a', description: 'mercado', amountCents: -700 }), txn({ id: 'b', description: 'PIX', amountCents: -30 })]
    const r = custos([], txns, catOf, '2026-03', new Map(), new Set(['mercado']))
    expect([r.fixas.map(x => x.categoryId), r.fixasCents, r.variaveis.map(x => x.categoryId), r.realCents]).toEqual([['mercado'], 700, [null], 30])
  })
})

describe('investido', () => {
  it('o que saiu na categoria Investimento no mês mais as linhas à mão; meta do bloco', () => {
    const inv: Record<string, Category> = { aporte: cat('investimento', false) }
    const txns = [txn({ description: 'aporte', amountCents: -30_000 }), txn({ description: 'aporte', amountCents: 5000 }), txn({ description: 'aporte', amountCents: -1, date: '2026-04-02' })]
    const r = investido([line({ grupo: 'meta', amountCents: 2000 })], txns, t => inv[t.description] ?? null, '2026-03', new Map([['investir', 50_000]]))
    expect([r.fromTxnsCents, r.realCents, r.goalCents, r.groups.length]).toEqual([25_000, 27_000, 50_000, 1]) // 300 aplicados − 50 resgatados
  })
  it('categoria criada que não conta como gasto (uma reserva) também é investimento; fatura e transferência não', () => {
    const cs: Record<string, Category> = { reserva: { ...cat('reserva', false), builtin: false }, fatura: cat('pagamento-de-fatura', false) }
    const txns = [txn({ description: 'reserva', amountCents: -700 }), txn({ description: 'fatura', amountCents: -900 })]
    expect(investido([], txns, t => cs[t.description] ?? null, '2026-03', new Map()).fromTxnsCents).toBe(700)
  })
})

describe('investido por destino e reserva', () => {
  it('aplicação e resgate do mesmo destino viram um grupo pelo saldo; destino marcado como reserva sai do investido', () => {
    const inv = (t: Txn) => (t.description === 'MERCADO' ? null : cat('investimento', false))
    const txns = [
      txn({ id: '1', description: 'APLICACAO RDB', amountCents: -797_050 }), txn({ id: '2', description: 'RESGATE RDB', amountCents: 750_000 }),
      txn({ id: '3', description: 'OPERACOES EM BOLSA PR 05/03/2026 NOTA Nº 1234567', amountCents: -120_000 }),
    ]
    const r = investido([], txns, inv, '2026-03', new Map())
    expect(r.groups.map(g => [g.name, g.inCents, g.outCents, g.netCents, g.txns.length])).toEqual([['Operacoes Em Bolsa', 120_000, 0, 120_000, 1], ['Rdb', 797_050, 750_000, 47_050, 2]])
    const res = investido([], txns, inv, '2026-03', new Map(), new Set(['rdb']))
    expect([res.groups.map(g => g.key), res.reservas.map(g => g.key), res.fromTxnsCents, res.reservaCents]).toEqual([['operacoes em bolsa'], ['rdb'], 120_000, 47_050])
  })
})

describe('investDest', () => {
  it('aplicação e resgate do mesmo produto têm a mesma chave nos formatos dos bancos', () => {
    const pairs = [['APLICACAO RDB', 'RESGATE RDB'], ['APLIC.CDB BANCO X', 'RESG.CDB BANCO X'], ['APLICACAO AUTOMATICA', 'RESGATE AUTOMATICO'],
      ['APLICACAO', 'RESGATE'], ['Dinheiro guardado', 'Dinheiro resgatado'], ['Aplicação em CDB Banco Azul', 'Resgate de CDB Banco Azul']]
    expect(pairs.map(([a, b]) => [investDest(a).key, investDest(b).key])).toEqual([
      ['rdb', 'rdb'], ['cdb banco x', 'cdb banco x'], ['automatica', 'automatica'], ['aplicacoes e resgates', 'aplicacoes e resgates'],
      ['dinheiro guardado', 'dinheiro guardado'], ['cdb banco azul', 'cdb banco azul'],
    ])
  })
  it('rendimento e dividendo não descontam do investido', () => {
    const inv = () => cat('investimento', false)
    const txns = [txn({ id: '1', description: 'APLICACAO CDB', amountCents: -100_000 }), txn({ id: '2', description: 'DIVIDENDOS AAAA3', amountCents: 8000 }),
      txn({ id: '3', description: 'CDB', amountCents: 500, operationType: 'RENDIMENTO_APLIC_FINANCEIRA' })]
    expect(investido([], txns, inv, '2026-03', new Map()).fromTxnsCents).toBe(100_000)
  })
})

describe('goalsFor', () => {
  it('sem plano no mês não há meta; meta de categoria apagada ou fora do gasto some', () => {
    const goals = [{ month: '2026-01', key: 'cat:mercado', amountCents: 100 }, { month: '2026-01', key: 'cat:velha', amountCents: 5 }, { month: '2026-01', key: 'cat:pagamento-de-fatura', amountCents: 5 }, { month: '2026-01', key: 'investir', amountCents: 9 }]
    const cats = [cat('mercado'), cat('pagamento-de-fatura', false)]
    expect(goalsFor(goals, ['2026-02'], '2026-03', cats).size).toBe(0)
    expect(Object.fromEntries(goalsFor(goals, ['2026-03'], '2026-03', cats))).toEqual({ 'cat:mercado': 100, investir: 9 })
  })
})

describe('averageByCategory', () => {
  it('média dos 3 meses anteriores, sem o mês atual', () => {
    const txns = [txn({ description: 'mercado', date: '2026-02-10', amountCents: -900 }), txn({ description: 'mercado', date: '2026-01-10', amountCents: -300 }), txn({ description: 'mercado', date: '2026-03-10', amountCents: -99_999 })]
    expect([...averageByCategory(txns, catOf, '2026-03')]).toEqual([['mercado', 400]])
  })
})

describe('outrasEntradas', () => {
  const conta = (id: string, kind: 'conta' | 'cartao') => ({ id, source: 'pluggy' as const, externalId: id, institution: 'Banco Laranja', name: id, kind, number: null, itemId: null, lastSyncAt: null })
  const tx = (id: string, accountId: string, date: string, amountCents: number, description: string) => ({ id, accountId, date, description, amountCents, pending: false, installment: null, operationType: null, fingerprint: id, sourceKey: 't' })
  const transf = { id: 'transferencia', name: 'Transferência', countsAsSpending: false, builtin: true, icon: null, color: null }
  const invest = { id: 'investimento', name: 'Investimento', countsAsSpending: false, builtin: true, icon: null, color: null }
  const cat = (t: { id: string }) => (t.id === 'minha' ? transf : t.id === 'resgate' ? invest : null)
  const salario = { id: 'l1', month: '2026-10', kind: 'entrada' as const, name: 'Salário', amountCents: 500000, recurring: true, position: 0, categoryId: null, installmentCurrent: null, installmentTotal: null, sourceId: null, sourceKey: null, grupo: null }
  const txns = [
    tx('sal', 'c1', '2026-10-05', 490000, 'TED EMPRESA FICTICIA'), // o salário do plano (±10%): não conta de novo
    tx('pix', 'c1', '2026-10-12', 15000, 'PIX RECEBIDO MARIA EXEMPLO'),
    tx('ted', 'c1', '2026-10-20', 80000, 'TED CLIENTE TESTE LTDA'),
    tx('minha', 'c1', '2026-10-08', 100000, 'TRANSFERENCIA ENTRE CONTAS'), // entre contas suas
    tx('eu', 'c1', '2026-10-09', 30000, 'PIX RECEBIDO ANA TITULAR'), // no nome do titular
    tx('pj', 'c1', '2026-10-10', 200000, 'PIX ANA CONSULTORIA'), // da empresa dele
    tx('resgate', 'c1', '2026-10-11', 50000, 'RESGATE CDB'),
    tx('estorno', 'k1', '2026-10-13', 9000, 'ESTORNO LOJA'), // cartão
    tx('set', 'c1', '2026-09-12', 7000, 'PIX RECEBIDO JOAO'), // outro mês
  ]
  it('o que entrou de terceiros na conta, sem o salário do plano nem dinheiro seu', () => {
    const r = outrasEntradas([salario], txns, [conta('c1', 'conta'), conta('k1', 'cartao')], cat, '2026-10', { names: ['Ana Titular'], companies: ['Ana Consultoria'] })
    expect(r.map(t => t.id)).toEqual(['pix', 'ted'])
  })
  it('salário pago em dois depósitos do mesmo pagador: a soma cobre a linha do plano', () => {
    const pj = { ...salario, id: 'l2', name: 'Salário PJ', amountCents: 1071040 }
    const dividido = [tx('a', 'c1', '2026-10-03', 724000, 'PIX EMPRESA FICTICIA SOFTWARE'), tx('b', 'c1', '2026-10-03', 336000, 'PIX EMPRESA FICTICIA SOFTWARE'), tx('pix', 'c1', '2026-10-12', 15000, 'PIX RECEBIDO MARIA EXEMPLO')]
    expect(outrasEntradas([pj], dividido, [conta('c1', 'conta')], cat, '2026-10', { names: [], companies: [] }).map(t => t.id)).toEqual(['pix'])
  })
  it('sem salário no plano, o depósito do salário também é entrada', () => {
    expect(outrasEntradas([], txns, [conta('c1', 'conta')], cat, '2026-10', { names: ['Ana Titular'], companies: ['Ana Consultoria'] }).map(t => t.id)).toEqual(['sal', 'pix', 'ted'])
  })
})

describe('defaultMonth', () => {
  it('prefere o mês de hoje, senão o último criado, senão hoje', () => {
    expect(defaultMonth(['2026-09', '2026-10', '2026-11'], '2026-10-27')).toBe('2026-10')
    expect(defaultMonth(['2026-08', '2026-09'], '2026-10-27')).toBe('2026-09')
    expect(defaultMonth([], '2026-10-27')).toBe('2026-10')
  })
})
