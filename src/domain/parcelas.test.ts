import { expect, test } from 'vitest'
import type { BudgetLine, Category, Txn } from './records'
import { installmentIn, normsOfKey, onCardBill, prepaidTxnIds, purchaseOfKey, purchases, remaining, staleInstallmentLines, withPurchaseCategory } from './parcelas'

let seq = 0
const t = (date: string, installment: string, amountCents: number, description: string, accountId = 'xp'): Txn =>
  ({ id: `t${seq++}`, accountId, date, description, amountCents: -amountCents, pending: false, installment, operationType: null, fingerprint: `f${seq}`, sourceKey: `s${seq}` })
const TODAY = '2026-11-03'

test('XP: 1ª com centavos a mais e as outras com a data do dia seguinte são uma compra só, ainda em aberto', () => {
  const [p, ...rest] = purchases([t('2026-08-16', '1/10', 14066, 'MP*LOJA AZUL'), t('2026-08-17', '2/10', 14059, 'MP*LOJA AZUL')], TODAY)
  expect(rest).toEqual([])
  expect(p).toMatchObject({ total: 10, maxN: 2, open: true, amountCents: 14059 })
  expect(installmentIn(p, '2026-11')).toBe(4) // datas coladas: conta da 1ª (agosto) até novembro
  expect(purchaseOfKey([p], 'parc:xp|loja azul|10|14066@2026-11')).toBe(p)
  expect(purchaseOfKey([p], 'parc:xp|loja azul|10|14059@2026-11')).toBe(p)
})

test('XP antecipada: as parcelas que faltavam chegam todas no mesmo dia e a compra fecha', () => {
  const rest = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => t('2026-07-12', `${n}/12`, 29583, 'AMAZONMKTPLC*CASA'))
  const [p] = purchases([t('2026-07-11', '1/12', 29584, 'AMAZONMKTPLC*CASA'), ...rest], TODAY)
  expect(p).toMatchObject({ maxN: 12, open: false })
})

test('Nubank: terminou (3/3 na fatura) fecha; antecipação com as últimas no mesmo dia também', () => {
  const steam = purchases([t('2026-09-13', '1/3', 4001, 'Pag*Jogos 1/3', 'nu'), t('2026-09-30', '2/3', 3999, 'Pag*Jogos 2/3', 'nu'), t('2026-10-01', '3/3', 3999, 'Pag*Jogos 3/3', 'nu')], TODAY)
  expect(steam).toHaveLength(1)
  expect(steam[0].open).toBe(false)
  const loja = purchases([7, 8, 9].map(n => t('2026-01-04', `${n}/9`, 6327, 'Shopee *Colchao', 'nu')), TODAY)
  expect(loja[0].open).toBe(false)
})

test('Mercado Pago: descrição que encurta no meio e parcela do mês seguinte pendente continuam a mesma compra', () => {
  const ts = [t('2026-03-31', '1/11', 3894, 'MERCADOLIVRE*MERCADOLIVRE', 'mp'), ...[2, 3, 4, 5, 6, 7].map(n => t(`2026-${String(n + 3).padStart(2, '0')}-05`, `${n}/11`, 3891, 'MERCADOLIVRE*MERCADOLIVRE', 'mp')),
    t('2026-11-03', '8/11', 3891, 'MERCADOLIVRE*MERC', 'mp'), t('2026-12-03', '9/11', 3891, 'MERCADOLIVRE*MERC', 'mp')]
  const [p, ...rest] = purchases(ts, TODAY)
  expect(rest).toEqual([])
  expect(p).toMatchObject({ maxN: 9, open: true })
  expect(installmentIn(p, '2026-11')).toBe(8) // datas de fatura: conta da mais recente até o mês
  expect(installmentIn(p, '2027-01')).toBe(10)
})

test('duas compras iguais no mesmo lugar não se misturam; última parcela com data futura ainda está em aberto', () => {
  const ps = purchases([t('2026-10-05', '1/2', 5000, 'LOJA'), t('2026-10-06', '1/2', 5000, 'LOJA'), t('2026-12-05', '2/2', 5000, 'LOJA')], TODAY)
  expect(ps).toHaveLength(2)
  expect(ps[0]).toMatchObject({ maxN: 2, open: true })
})

test('parcela repetida sozinha de uma compra que já teria terminado pelo calendário não fica em aberto', () => {
  const ps = purchases([t('2026-04-05', '1/3', 40522, 'LOJA X'), t('2026-04-06', '1/3', 40622, 'LOJA X'), t('2026-04-07', '2/3', 40622, 'LOJA X'), t('2026-04-07', '3/3', 40622, 'LOJA X')], TODAY)
  expect(ps.map(p => p.open)).toEqual([false, false])
})

test('limpeza do plano: tira quitada e repetida, deixa a aberta e a última parcela de verdade', () => {
  const line = (id: string, month: string, current: number, total: number, sourceKey: string): BudgetLine =>
    ({ id, month, kind: 'saida', name: id, amountCents: 1, recurring: true, position: 0, categoryId: null, installmentCurrent: current, installmentTotal: total, sourceId: null, sourceKey, grupo: 'fixo' })
  const ps = purchases([
    t('2026-08-16', '1/10', 14066, 'MP*LOJA AZUL'), t('2026-08-17', '2/10', 14059, 'MP*LOJA AZUL'), // XP em aberto
    t('2026-07-11', '1/12', 29584, 'CASA', 'xp'), ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => t('2026-07-12', `${n}/12`, 29583, 'CASA')), // XP antecipada
    t('2026-09-05', '1/2', 5000, 'FIM', 'mp'), t('2026-10-05', '2/2', 5000, 'FIM', 'mp'), // terminou em outubro
  ], TODAY)
  const lines = [
    line('azul4', '2026-11', 4, 10, 'parc:xp|loja azul|10|14066@2026-11'), line('azul5', '2026-11', 5, 10, 'parc:xp|loja azul|10|14059@2026-11'),
    line('casa', '2026-11', 5, 12, 'parc:xp|casa|12|29584@2026-11'),
    line('fim-out', '2026-10', 2, 2, 'parc:mp|fim|2|5000@2026-10'),
    line('mao', '2026-11', 3, 6, null as unknown as string), line('passado', '2026-09', 2, 12, 'parc:xp|casa|12|29584@2026-09'),
  ]
  expect(staleInstallmentLines(lines, ps, '2026-10').map(l => l.id).sort()).toEqual(['azul5', 'casa'])
})

test('antecipada: parcelas 2+ da mesma compra na mesma data não são gasto do mês; a cobrança normal da XP (1ª + 2ª em dias seguidos) fica', () => {
  const air = [t('2026-10-02', '1/6', 17335, 'AIRBNB'), t('2026-11-03', '2/6', 17333, 'AIRBNB'), ...[3, 4, 5, 6].map(n => t('2026-11-10', `${n}/6`, 17333, 'AIRBNB'))]
  const normal = [t('2026-10-09', '1/3', 10401, 'CEA'), t('2026-10-10', '2/3', 10399, 'CEA')]
  const ids = prepaidTxnIds(purchases([...air, ...normal], '2026-11-10'), '2026-11-10')
  expect([...ids].sort()).toEqual(air.slice(2).map(x => x.id).sort())
  expect(prepaidTxnIds(purchases(air, '2026-12-05'), '2026-12-05').size).toBe(0) // mês fechado: como o banco mandou
})

test('a parcela do plano segue a categoria atual da compra; linha à mão e compra sem categoria ficam como estão', () => {
  const txns = [t('2026-10-05', '1/3', 10000, 'LOJA X', 'nu'), t('2026-11-05', '2/3', 10000, 'LOJA X', 'nu')]
  const ps = purchases(txns, TODAY)
  const linha = (sourceKey: string | null) => ({ categoryId: 'lazer', sourceKey }) as BudgetLine
  const linhas = [linha('parc:nu|loja x|3|10000@2026-12'), linha(null)]
  const compras = { id: 'compras' } as Category
  expect(withPurchaseCategory(linhas, ps, txns, x => (x.id === txns[1].id ? compras : null)).map(l => l.categoryId)).toEqual(['compras', 'lazer'])
  expect(withPurchaseCategory(linhas, ps, txns, () => null).map(l => l.categoryId)).toEqual(['lazer', 'lazer'])
})

test('quitada pela pessoa: fecha sem esperar o banco, tira a linha do plano, e a compra igual feita depois segue em aberto', () => {
  const txns = [t('2026-09-10', '1/6', 5000, 'LOJA X', 'nu'), t('2026-10-10', '2/6', 5000, 'LOJA X', 'nu')]
  const [aberta] = purchases(txns, TODAY)
  expect(remaining(aberta, TODAY)).toEqual({ count: 4, cents: 20000 })
  const paid = Object.fromEntries([...aberta.keys].map(k => [k, TODAY]))
  const [p] = purchases(txns, TODAY, paid)
  expect(p).toMatchObject({ open: false, paidOff: TODAY })
  const line = { id: 'l', month: '2026-11', kind: 'saida', installmentCurrent: 3, installmentTotal: 6, sourceKey: `${[...p.keys][0]}@2026-11` } as BudgetLine
  expect(staleInstallmentLines([line], [aberta], '2026-11')).toEqual([])
  expect(staleInstallmentLines([line], [p], '2026-11')).toEqual([line])
  const nova = purchases([t('2026-11-20', '1/6', 5000, 'LOJA X', 'nu')], '2026-11-21', paid)
  expect(nova[0]).toMatchObject({ open: true })
  expect(nova[0].paidOff).toBeUndefined()
})

test('quitada: a última parcela do banco que data tudo pela compra também sai', () => {
  const txns = [1, 2, 3].map(n => t(n === 1 ? '2026-08-16' : '2026-08-17', `${n}/4`, 9000, 'LOJA AZUL'))
  const key = 'parc:xp|loja azul|4|9000'
  const line = { id: 'l', month: '2026-11', kind: 'saida', installmentCurrent: 4, installmentTotal: 4, sourceKey: `${key}@2026-11` } as BudgetLine
  expect(staleInstallmentLines([line], purchases(txns, TODAY, { [key]: TODAY }), '2026-11')).toEqual([line])
})

test('normsOfKey: as descrições de todas as variações da compra, a da assinatura, e nada para linha à mão', () => {
  const ps = purchases([t('2026-09-10', '1/6', 5000, 'MP*LOJA AZUL', 'mp'), t('2026-10-10', '2/6', 5000, 'MP*LOJA', 'mp')], TODAY)
  expect(normsOfKey(ps, 'parc:mp|loja|6|5000@2026-11').sort()).toEqual(['loja', 'loja azul'])
  expect(normsOfKey([], 'sub:c1|netflix com@2026-11')).toEqual(['netflix com'])
  expect(normsOfKey(ps, 'bem:1@2026-11')).toEqual([])
  expect(normsOfKey(ps, null)).toEqual([])
})

test('parcela do mês sem lançamento: já está no cartão que informa a fatura; no que não informa, segue a pagar', () => {
  const [p] = purchases([t('2026-10-27', '1/2', 44000, 'LOJA ESPORTE')], TODAY)
  expect(onCardBill(p, 2, TODAY, new Set(['xp']))).toBe(true)
  expect(onCardBill(p, 2, TODAY, new Set(['nu']))).toBe(false)
  expect(onCardBill(p, 1, TODAY, new Set())).toBe(true) // apareceu
  expect(onCardBill(null, null, TODAY, new Set(['xp']))).toBe(false) // assinatura ou linha à mão
})
