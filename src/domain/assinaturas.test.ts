import { describe, expect, it } from 'vitest'
import type { BudgetLine, Category, Txn } from './records'
import { chargesOf, defaultTerms, detectSubscriptions, nextDue, withSubscriptionPrice, type ManualSub } from './assinaturas'

const txn = (o: Partial<Txn>): Txn => ({ id: 't', accountId: 'c1', date: '2026-07-05', description: 'NETFLIX', amountCents: -3990, pending: false, installment: null, operationType: null, fingerprint: 'fp', sourceKey: 's', ...o })
const semCat = () => null
const netflix = [txn({ date: '2026-07-05' }), txn({ date: '2026-08-05' }), txn({ date: '2026-09-05' })]

describe('detectSubscriptions', () => {
  it('três cobranças mensais viram assinatura com próxima data', () => {
    const [s] = detectSubscriptions(netflix, semCat, [], '2026-09-20')
    expect(s).toMatchObject({ merchantKey: 'c1|netflix', name: 'NETFLIX', period: 'mensal', amountCents: 3990, monthlyCents: 3990, yearlyCents: 47880, lastDate: '2026-09-05', nextDate: '2026-10-05', active: true, charges: 3 })
  })
  it('valor informado pela pessoa: vale até a cobrança nova, e um aumento grande não derruba a assinatura', () => {
    const prices = { 'c1|netflix': { cents: 5990, day: '2026-09-20' } }
    const [s] = detectSubscriptions(netflix, semCat, [], '2026-09-21', {}, prices)
    expect(s).toMatchObject({ amountCents: 5990, yearlyCents: 71880, lastCents: 3990, informed: true, previousAmountCents: 3990 })
    const [pend] = detectSubscriptions([...netflix, txn({ date: '2026-10-05', amountCents: -5990, pending: true })], semCat, [], '2026-10-06', {}, prices)
    expect(pend).toMatchObject({ amountCents: 5990, lastCents: 5990, lastDate: '2026-10-05' })
    const cobrou = [...netflix, txn({ date: '2026-10-05', amountCents: -5990 })]
    expect(detectSubscriptions(cobrou, semCat, [], '2026-10-06')).toEqual([])
    expect(detectSubscriptions(cobrou, semCat, [], '2026-10-06', {}, prices)[0]).toMatchObject({ amountCents: 5990, informed: false, previousAmountCents: 3990 })
  })
  it('linha do plano: o mês cobrado leva a cobrança, os seguintes o valor novo, os de antes ficam', () => {
    const [s] = detectSubscriptions(netflix, semCat, [], '2026-09-21', {}, { 'c1|netflix': { cents: 5990, day: '2026-09-20' } })
    const l = (month: string, sourceKey = `sub:c1|netflix@${month}`) => ({ id: month, month, amountCents: 1000, sourceKey }) as BudgetLine
    expect(withSubscriptionPrice([l('2026-08'), l('2026-09'), l('2026-10'), l('2026-10', 'sub:c1|outra@2026-10')], [s]).map(x => x.amountCents)).toEqual([1000, 3990, 5990, 1000])
  })
  it('variação de centavos não vira "subiu"', () => {
    const [s] = detectSubscriptions([netflix[0], txn({ date: '2026-08-05', amountCents: -34414 }), txn({ date: '2026-09-05', amountCents: -34506 })].map((t, i) => (i ? t : { ...t, amountCents: -34414 })), semCat, [], '2026-09-20')
    expect(s.previousAmountCents).toBeNull()
  })
  it('marcada "cancelei": para na hora, mesmo com a última cobrança recente; cobrou de novo depois, volta a ativa', () => {
    const [s] = detectSubscriptions(netflix, semCat, [], '2026-09-20', { 'c1|netflix': '2026-09-10' })
    expect(s).toMatchObject({ active: false, canceledAt: '2026-09-10' })
    const [de] = detectSubscriptions([...netflix, txn({ date: '2026-10-05' })], semCat, [], '2026-10-20', { 'c1|netflix': '2026-09-10' })
    expect(de).toMatchObject({ active: true, canceledAt: null })
  })
  it('cobrança do mês ainda pendente no cartão: já cobrou, a próxima vai para o mês seguinte', () => {
    const t = [...netflix, txn({ date: '2026-10-05', pending: true }), txn({ date: '2026-10-02', amountCents: -8790, pending: true })]
    const [s] = detectSubscriptions(t, semCat, [], '2026-10-20')
    expect(s).toMatchObject({ lastDate: '2026-10-05', nextDate: '2026-11-05', charges: 3, amountCents: 3990 })
  })
  it('compra pendente parecida longe da data esperada não conta como a cobrança do mês', () => {
    const [s] = detectSubscriptions([...netflix, txn({ date: '2026-09-12', pending: true })], semCat, [], '2026-09-20')
    expect(s).toMatchObject({ lastDate: '2026-09-05', nextDate: '2026-10-05' })
  })
  it('aumento de até 15% continua assinatura e usa a última cobrança', () => {
    const t = [netflix[0], netflix[1], txn({ date: '2026-09-05', amountCents: -4490 })]
    expect(detectSubscriptions(t, semCat, [], '2026-09-20')[0].amountCents).toBe(4490)
  })
  it('débito automático com 1ª fatura proporcional, reajuste e um mês pago por Pix continua assinatura', () => {
    const v = [-23391, -30499, -30499, -33499, -33499, -33499]
    const datas = ['2026-01-07', '2026-02-09', '2026-03-09', '2026-04-07', '2026-06-08', '2026-07-07'] // maio pago por fora
    const [s] = detectSubscriptions(datas.map((date, i) => txn({ description: 'OPERADORA', date, amountCents: v[i] })), semCat, [], '2026-07-20')
    expect(s).toMatchObject({ period: 'mensal', amountCents: 33499, active: true, nextDate: '2026-08-07' })
  })
  it('dois meses pulados seguidos ou só um mês normal não viram mensal', () => {
    expect(detectSubscriptions(['2026-01-05', '2026-04-05', '2026-05-05'].map(date => txn({ date })), semCat, [], '2026-05-20')).toEqual([])
    expect(detectSubscriptions(['2026-01-05', '2026-03-05', '2026-04-05'].map(date => txn({ date })), semCat, [], '2026-04-20')).toEqual([])
  })
  it('parcelas nunca viram assinatura', () => {
    const t = netflix.map((n, i) => ({ ...n, installment: `${i + 1}/3` }))
    expect(detectSubscriptions(t, semCat, [], '2026-09-20')).toEqual([])
  })
  it('compras no mercado com valores diferentes não viram', () => {
    const t = [txn({ description: 'MERCADO', date: '2026-07-05', amountCents: -8000 }), txn({ description: 'MERCADO', date: '2026-08-04', amountCents: -23000 }), txn({ description: 'MERCADO', date: '2026-09-06', amountCents: -12000 })]
    expect(detectSubscriptions(t, semCat, [], '2026-09-20')).toEqual([])
  })
  const contas = () => ({ id: 'contas', name: 'Contas', countsAsSpending: true, builtin: true, icon: null, color: null }) as Category
  const serie = (description: string, day: number, from: string, cents: number[], o: Partial<Txn> = {}) => cents.map((c, i) => {
    const d = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5)) - 1 + i, day)).toISOString().slice(0, 10)
    return txn({ id: `${description}${d}${c}`, description, date: d, amountCents: -c, ...o })
  })
  it('conta de todo mês com valor que muda (celular) é assinatura pelo último valor, mas só em Contas ou Assinaturas', () => {
    const cel = serie('OPERADORA', 7, '2026-04', [33499, 33499, 33499, 33499, 33499, 33499, 33499, 26054, 14499])
    expect(detectSubscriptions(cel, contas, [], '2026-12-25')).toMatchObject([{ period: 'mensal', amountCents: 14499, nextDate: '2027-01-07', active: true }])
    expect(detectSubscriptions(cel.slice(-4), semCat, [], '2026-12-25')).toEqual([])
    // três meses com valores soltos ainda é pouco
    expect(detectSubscriptions(cel.slice(-3), contas, [], '2026-12-25')).toEqual([])
    // a do mês ainda pendente conta com o valor que vier
    expect(detectSubscriptions([...cel, txn({ description: 'OPERADORA', date: '2027-01-07', amountCents: -20000, pending: true })], contas, [], '2027-01-08')[0]).toMatchObject({ lastDate: '2027-01-07', lastCents: 20000 })
  })
  it('cobrança fixa no meio de compras avulsas, com meses em que o banco escreveu outro nome', () => {
    const loja = [...serie('LOJA.COM/BILL', 13, '2025-11', [1990, 1990, 1990]), ...serie('LOJACOMBILL', 13, '2026-02', [1990, 1990, 1990]), ...serie('LOJA.COM/BILL', 13, '2026-05', Array(7).fill(1990))]
    const avulsas = [['2026-07-08', 2190], ['2026-07-10', 550], ['2026-07-13', 390], ['2026-07-21', 190], ['2026-08-30', 190]].map(([date, v]) => txn({ description: 'LOJA.COM/BILL', date: date as string, amountCents: -(v as number) }))
    const pendente = txn({ id: 'p', description: 'LOJA.COM/BILL', date: '2026-12-13', amountCents: -1990, pending: true })
    expect(detectSubscriptions([...loja, ...avulsas, pendente], semCat, [], '2026-12-25').filter(s => s.active)).toMatchObject([{ amountCents: 1990, lastDate: '2026-12-13', nextDate: '2027-01-13', active: true, chargeId: 'p' }])
    expect(detectSubscriptions(avulsas, semCat, [], '2026-12-25')).toEqual([])
  })
  it('plano com reajuste e compras avulsas; a pendente vem com a cidade grudada no nome', () => {
    const plano = serie('PET*PET SAUD', 19, '2025-11', [...Array(12).fill(4990), 5212])
    const avulsas = [['2026-05-12', 4491], ['2026-05-14', 18195], ['2026-05-19', 10800], ['2026-06-25', 10800]].map(([date, v]) => txn({ description: 'PET*PET SAUD', date: date as string, amountCents: -(v as number) }))
    const pendente = txn({ id: 'p', description: 'PET*PET SAUDSAO PAULO', date: '2026-12-19', amountCents: -5212, pending: true })
    expect(detectSubscriptions([...plano, ...avulsas, pendente], contas, [], '2026-12-25')).toMatchObject([{ amountCents: 5212, previousAmountCents: null, lastDate: '2026-12-19', chargeId: 'p', active: true }])
  })
  it('o valor segue o reajuste sozinho, já com a cobrança pendente e mesmo acima de 15%', () => {
    const base = serie('STREAM', 5, '2026-06', [3990, 3990, 3990, 3990]), avulsa = txn({ description: 'STREAM', date: '2026-08-20', amountCents: -990 })
    const novo = (date: string, o: Partial<Txn> = {}) => txn({ id: 'novo', description: 'STREAM', date, amountCents: -5590, ...o })
    const [pend] = detectSubscriptions([...base, novo('2026-10-06', { pending: true })], semCat, [], '2026-10-07')
    expect(pend).toMatchObject({ amountCents: 5590, previousAmountCents: 3990, lastDate: '2026-10-06', informed: false })
    for (const t of [[...base, novo('2026-10-06')], [...base, avulsa, novo('2026-10-06')], [...base, avulsa, novo('2026-10-06'), novo('2026-11-05')]])
      expect(detectSubscriptions(t, semCat, [], '2026-11-07')).toMatchObject([{ amountCents: 5590, active: true }])
    // o informado cede para a cobrança seguinte, ainda pendente
    expect(detectSubscriptions([...base, novo('2026-10-06', { pending: true })], semCat, [], '2026-10-07', {}, { 'c1|stream': { cents: 4500, day: '2026-09-20' } })[0]).toMatchObject({ amountCents: 5590, informed: false })
    // compra avulsa fora do dia, ou de valor muito diferente, não é reajuste
    for (const t of [novo('2026-10-20', { pending: true }), novo('2026-10-05', { pending: true, amountCents: -990 })])
      expect(detectSubscriptions([...base, t], semCat, [], '2026-10-21')[0]).toMatchObject({ amountCents: 3990, lastDate: '2026-09-05' })
  })
  it('gastos parecidos uma vez por mês, com centavos diferentes, não viram', () => {
    expect(detectSubscriptions([...serie('BAR', 10, '2026-08', [5010, 5240, 4890, 5130]), txn({ description: 'BAR', date: '2026-11-12', amountCents: -9000 })], semCat, [], '2026-11-20')).toEqual([])
  })
  it('serviço (telefonia, streaming, seguro) entra na primeira cobrança; loja marcada como telefonia e pagamento antigo, não', () => {
    const tel = { pluggyCategory: 'Telecommunications' }
    const pix = txn({ description: 'Transferência enviada pelo Pix - TELEFONICA BRASIL S A', date: '2026-12-03', amountCents: -5162, ...tel })
    const outroPix = txn({ description: 'Transferência enviada pelo Pix - FULANO', date: '2026-12-04', amountCents: -1000, pluggyCategory: 'Transfer - PIX' })
    expect(detectSubscriptions([pix, outroPix], contas, [], '2026-12-25')).toMatchObject([{ amountCents: 5162, charges: 1, nextDate: '2027-01-03', active: true }])
    const capinha = txn({ description: 'MERCADO*FELIPE', date: '2026-12-02', ...tel }), compra = txn({ description: 'MERCADO*JUNIOR', date: '2026-11-02', pluggyCategory: 'Shopping' })
    expect(detectSubscriptions([capinha, compra], contas, [], '2026-12-25')).toEqual([])
    expect(detectSubscriptions([{ ...pix, date: '2026-07-07' }], contas, [], '2026-12-25')).toEqual([])
  })
  it('próxima cobrança mensal limita ao último dia do mês', () => {
    const t = [txn({ date: '2025-11-30' }), txn({ date: '2025-12-31' }), txn({ date: '2026-01-31' })]
    expect(detectSubscriptions(t, semCat, [], '2026-02-01')[0].nextDate).toBe('2026-02-28')
  })
  it('anual: duas cobranças com ~1 ano', () => {
    const t = [txn({ description: 'SEGURO', date: '2025-03-10', amountCents: -120000 }), txn({ description: 'SEGURO', date: '2026-03-12', amountCents: -120000 })]
    expect(detectSubscriptions(t, semCat, [], '2026-06-01')[0]).toMatchObject({ period: 'anual', monthlyCents: 10000, yearlyCents: 120000, nextDate: '2027-03-12', active: true })
  })
  it('um mês sem cobrar ainda é ativa (atrasada); mais de 70 dias fica parada', () => {
    expect(detectSubscriptions(netflix, semCat, [], '2026-11-04')[0]).toMatchObject({ active: true, nextDate: '2026-10-05' })
    expect(detectSubscriptions(netflix, semCat, [], '2026-11-15')[0].active).toBe(false)
  })
  it('estorno da última cobrança e a seguinte não veio: encerrada; antes do prazo ou se cobrar de novo, segue ativa', () => {
    const t = [...netflix, txn({ date: '2026-09-05', amountCents: 1333 })]
    expect(detectSubscriptions(t, semCat, [], '2026-10-15')[0]).toMatchObject({ active: true })
    expect(detectSubscriptions(t, semCat, [], '2026-10-16')[0]).toMatchObject({ active: false, refundedAt: '2026-09-05', canceledAt: null })
    expect(detectSubscriptions([...t, txn({ date: '2026-10-05' })], semCat, [], '2026-10-20')[0]).toMatchObject({ active: true })
  })
  it('dispensada não aparece', () => {
    expect(detectSubscriptions(netflix, semCat, ['c1|netflix'], '2026-09-20')).toEqual([])
  })
  it('ignora receitas, pendentes e categorias que não contam como gasto', () => {
    const naoGasto: Category = { id: 'x', name: 'x', countsAsSpending: false, builtin: true, icon: null, color: null }
    expect(detectSubscriptions(netflix, () => naoGasto, [], '2026-09-20')).toEqual([])
    expect(detectSubscriptions(netflix.map(n => ({ ...n, pending: true })), semCat, [], '2026-09-20')).toEqual([])
    expect(detectSubscriptions(netflix.map(n => ({ ...n, amountCents: 3990 })), semCat, [], '2026-09-20')).toEqual([])
  })
  it('contas diferentes não se misturam e ordena por monthlyCents desc', () => {
    const outra = [txn({ description: 'SPOTIFY', date: '2026-07-01', amountCents: -2000 }), txn({ description: 'SPOTIFY', date: '2026-07-31', amountCents: -2000 }), txn({ description: 'SPOTIFY', date: '2026-08-30', amountCents: -2000 })]
    expect(detectSubscriptions([...outra, ...netflix], semCat, [], '2026-09-01').map(s => s.name)).toEqual(['NETFLIX', 'SPOTIFY'])
    expect(detectSubscriptions([...netflix.slice(0, 2), txn({ accountId: 'c2', date: '2026-09-05' })], semCat, [], '2026-09-20')).toEqual([])
  })
})

describe('previousAmountCents', () => {
  it('guarda o valor anterior quando a última cobrança subiu', () => {
    const subs = detectSubscriptions([...netflix.slice(0, 2), txn({ date: '2026-09-05', amountCents: -4490 })], semCat, [], '2026-09-20')
    expect(subs[0].previousAmountCents).toBe(3990)
  })
  it('é null quando o valor é estável', () => {
    expect(detectSubscriptions(netflix, semCat, [], '2026-09-20')[0].previousAmountCents).toBeNull()
  })
})

describe('assinatura adicionada à mão', () => {
  const tim = [['2026-09-08', 33499], ['2026-10-07', 33499], ['2026-11-09', 26054], ['2026-12-07', 14499]].map(([date, c], i) => txn({ id: `tim${i}`, description: 'TIM', date: date as string, amountCents: -(c as number) }))
  const manual = (o: Partial<ManualSub> = {}): Record<string, ManualSub> => ({ 'manual:1': { name: 'TIM', terms: ['tim'], cents: 14499, day: '2026-12-25', due: '2027-01-07', period: 'mensal', ...o } })
  const find = (t: Txn[], m: Record<string, ManualSub>, today = '2026-12-25', canceled = {}) => detectSubscriptions(t, semCat, [], today, canceled, {}, m)

  it('valor que muda muito não é detectado sozinho, mas à mão acha as cobranças', () => {
    expect(find(tim, {})).toEqual([])
    expect(find(tim, manual())).toMatchObject([{ merchantKey: 'manual:1', name: 'TIM', amountCents: 14499, informed: false, lastDate: '2026-12-07', nextDate: '2027-01-07', active: true, charges: 4, manual: { replaces: ['c1|tim'], txnIds: ['tim0', 'tim1', 'tim2', 'tim3'] } }])
  })
  it('sem cobrança ainda usa o que a pessoa informou; quando ela chega, vale a cobrança', () => {
    const m = manual({ name: 'Vivo', terms: defaultTerms('Vivo'), cents: 6000, due: '2027-01-03' })
    expect(find([], m)[0]).toMatchObject({ amountCents: 6000, informed: true, lastDate: null, nextDate: '2027-01-03', active: true, categoryId: 'assinaturas' })
    const pix = txn({ id: 'v', description: 'Transferência enviada pelo Pix TELEFONICA BRASIL S A', date: '2027-01-04', amountCents: -5162 })
    expect(find([pix], m, '2027-01-05')[0]).toMatchObject({ amountCents: 5162, informed: false, lastDate: '2027-01-04', nextDate: '2027-02-04' })
  })
  it('a automática do mesmo lugar dá lugar à adicionada, sem duplicar', () => {
    expect(find(netflix, manual({ name: 'Netflix', terms: ['netflix'], cents: 3990, due: '2026-10-05', day: '2026-09-10' }), '2026-09-20').map(s => s.merchantKey)).toEqual(['manual:1'])
  })
  it('só pega a palavra inteira, e só gasto', () => {
    const t = [txn({ description: 'CONTA INVESTIMENTO' }), txn({ description: 'TIM SA' }), txn({ description: 'TIM', amountCents: 500 })]
    expect(chargesOf(t, semCat, ['tim']).map(x => x.description)).toEqual(['TIM SA'])
  })
  it('a data que passou anda para o próximo período; cancelada sai das ativas', () => {
    expect(nextDue('2026-08-31', 'mensal', '2026-12-25')).toBe('2026-12-31')
    expect(nextDue('2025-03-10', 'anual', '2026-12-25')).toBe('2027-03-10')
    expect(find(tim, manual(), '2026-12-25', { 'manual:1': '2026-12-25' })[0]).toMatchObject({ active: false, canceledAt: '2026-12-25' })
  })
})
