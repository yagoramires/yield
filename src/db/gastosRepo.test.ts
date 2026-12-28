import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test } from 'vitest'
import { loadAll, replaceBankInvestments } from './repo'
import { createLegacySqliteDb, createTestDb, tmpPath, type Db } from './testDb'
import {
  deleteAccount, deleteCategory, deletePluggyItem, deleteRule, dismissSubscription, insertTxns, loadGastos,
  replaceWindow, saveCategory, setSubscriptionCanceled, savePluggyItem, saveRule, setLastSync, setOverride, updateCategory, upsertAccount,
  saveCompanyNames, saveOwnerNames, setCategoryPlanKind, setCategoryParent, confirmSubscription, saveAlias, saveManualSubscription, setPurchasesPaidOff, setSubscriptionPrice,
} from './gastosRepo'
import { loadOrcamento, saveGoals, saveLine } from './orcamentoRepo'

let db: Db
beforeEach(async () => { db = await createTestDb() })

const conta = { source: 'arquivo' as const, externalId: 'ext-1', institution: 'Banco X', name: 'Corrente', kind: 'conta' as const, number: '123', itemId: null, lastSyncAt: null }
const tx = (key: string, date: string, extra = {}) => ({ date, description: `Loja ${key}`, amountCents: -1000, pending: false, installment: null, operationType: null, fingerprint: `fp-${key}`, sourceKey: key, ...extra })

describe('contas e transações', () => {
  test('upsertAccount mantém o id, atualiza campos e preserva last_sync_at', async () => {
    const id = await upsertAccount(db, conta)
    await setLastSync(db, id, '2026-01-01T00:00:00Z')
    const id2 = await upsertAccount(db, { ...conta, name: 'Nova', lastSyncAt: null })
    expect(id2).toBe(id)
    const [a] = (await loadGastos(db)).accounts
    expect(a).toMatchObject({ name: 'Nova', lastSyncAt: '2026-01-01T00:00:00Z' })
  })
  test('replaceWindow troca só a janela e mantém o mais antigo', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-01-05'), tx('b', '2026-02-10'), tx('c', '2026-02-20')])
    const r = await replaceWindow(db, id, '2026-02-01', [tx('d', '2026-02-15', { pending: true })])
    expect(r).toEqual({ inserted: 1, removed: 2 })
    const { txns } = await loadGastos(db)
    expect(txns.map(t => t.sourceKey).sort()).toEqual(['a', 'd'])
    expect(txns.find(t => t.sourceKey === 'd')!.pending).toBe(true)
  })
  test('replaceWindow conta como novo só o sourceKey que não existia e como removido só o que não voltou', async () => {
    const id = await upsertAccount(db, conta)
    const janela = [tx('a', '2026-02-10'), tx('b', '2026-02-20')]
    expect(await replaceWindow(db, id, '2026-02-01', janela)).toEqual({ inserted: 2, removed: 0 })
    expect(await replaceWindow(db, id, '2026-02-01', janela)).toEqual({ inserted: 0, removed: 0 })
    expect(await replaceWindow(db, id, '2026-02-01', [tx('b', '2026-02-20'), tx('c', '2026-02-25')])).toEqual({ inserted: 1, removed: 1 })
  })
  test('replaceWindow remove também a linha cujo sourceKey volta com data anterior a from', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-02-01')])
    await replaceWindow(db, id, '2026-02-02', [tx('a', '2026-01-31')]) // virou fuso
    const { txns } = await loadGastos(db)
    expect(txns).toHaveLength(1)
    expect(txns[0].date).toBe('2026-01-31')
  })
  test('replaceWindow com insert inválido no meio não perde a janela antiga', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-02-10'), tx('b', '2026-02-20')])
    const ruim = [tx('x', '2026-02-12'), tx('x', '2026-02-13')] // sourceKey repetido
    await expect(replaceWindow(db, id, '2026-02-01', ruim)).rejects.toThrow()
    expect((await loadGastos(db)).txns.map(t => t.sourceKey).sort()).toEqual(['a', 'b'])
  })
  test('replaceWindow grava tudo num comando só: função que morre no meio não leva lançamentos', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-02-10'), tx('b', '2026-02-20')])
    let n = 0
    const contador: Db = { ...db, execute: (sql, p) => { n++; return db.execute(sql, p) } }
    await replaceWindow(contador, id, '2026-02-01', [tx('b', '2026-02-20'), tx('c', '2026-02-21')])
    expect(n).toBe(1)
    expect((await loadGastos(db)).txns.map(t => t.sourceKey).sort()).toEqual(['b', 'c'])
    await replaceWindow(db, id, '2026-02-01', [])
    expect((await loadGastos(db)).txns).toEqual([])
  })
  test('insertTxns pula sourceKey repetido', async () => {
    const id = await upsertAccount(db, conta)
    expect(await insertTxns(db, id, [tx('a', '2026-02-10'), tx('b', '2026-02-11')])).toEqual({ inserted: 2, skipped: 0 })
    expect(await insertTxns(db, id, [tx('b', '2026-02-11'), tx('c', '2026-02-12'), tx('c', '2026-02-12')])).toEqual({ inserted: 1, skipped: 2 })
  })
  test('apagar conta apaga as transações', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-02-10')])
    await deleteAccount(db, id)
    const d = await loadGastos(db)
    expect(d.accounts).toHaveLength(0)
    expect(d.txns).toHaveLength(0)
  })
  test('ajuste por fingerprint sobrevive a replaceWindow', async () => {
    const id = await upsertAccount(db, conta)
    await insertTxns(db, id, [tx('a', '2026-02-10')])
    await setOverride(db, 'fp-a', 'lazer')
    await replaceWindow(db, id, '2026-02-01', [tx('a', '2026-02-10')])
    expect((await loadGastos(db)).overrides).toEqual({ 'fp-a': 'lazer' })
    await setOverride(db, 'fp-a', null)
    expect((await loadGastos(db)).overrides).toEqual({})
  })
})

describe('categorias, regras e demais tabelas', () => {
  test('categorias padrão semeadas', async () => {
    const { categories } = await loadGastos(db)
    expect(categories).toHaveLength(17)
    expect(categories.filter(c => !c.countsAsSpending).map(c => c.name).sort()).toEqual(['Investimento', 'Pagamento de fatura', 'Receita', 'Transferência'])
    expect(categories.every(c => c.builtin)).toBe(true)
  })
  test('categorias saem na ordem de criação: padrão na ordem do seed, depois as do usuário', async () => {
    await saveCategory(db, 'Zebra', true); await saveCategory(db, 'Abelha', true)
    const names = (await loadGastos(db)).categories.map(c => c.name)
    expect([names.slice(0, 3), names.slice(-2)]).toEqual([['Alimentação', 'Mercado', 'Transporte'], ['Zebra', 'Abelha']])
  })
  test('deleteCategory de builtin lança; custom remove regras e ajustes', async () => {
    await expect(deleteCategory(db, 'lazer', null)).rejects.toThrow('Categoria padrão não pode ser apagada')
    const id = await saveCategory(db, 'Pets', true)
    await saveRule(db, 'petz', id)
    await setOverride(db, 'fp-z', id)
    await deleteCategory(db, id, null)
    const d = await loadGastos(db)
    expect(d.categories.find(c => c.id === id)).toBeUndefined()
    expect(d.rules).toHaveLength(0)
    expect(d.overrides).toEqual({})
  })
  test('updateCategory grava nome, ícone e cor; conta como gasto só muda nas do usuário', async () => {
    await updateCategory(db, 'lazer', { name: 'Diversão', icon: 'gamepad-2', color: '#ff8fd0', countsAsSpending: false })
    const id = await saveCategory(db, 'Pets', true, { icon: 'paw-print', color: '#f5d76e' })
    await updateCategory(db, id, { name: 'Animais', icon: 'paw-print', color: '#6fdc8c', countsAsSpending: false })
    const { categories } = await loadGastos(db)
    expect(categories.find(c => c.id === 'lazer')).toMatchObject({ name: 'Diversão', icon: 'gamepad-2', color: '#ff8fd0', countsAsSpending: true })
    expect(categories.find(c => c.id === id)).toMatchObject({ name: 'Animais', icon: 'paw-print', color: '#6fdc8c', countsAsSpending: false })
    expect(categories.find(c => c.id === 'mercado')).toMatchObject({ icon: null, color: null })
  })
  const linhaPets = (categoryId: string) => saveLine(db, { month: '2026-10', kind: 'saida', name: 'Ração', amountCents: 9000, recurring: false, position: 0, categoryId, installmentCurrent: null, installmentTotal: null, sourceId: null, grupo: null, sourceKey: null })
  test('deleteCategory move compras, regras e orçamento para outra categoria', async () => {
    const pets = await saveCategory(db, 'Pets', true)
    await saveRule(db, 'petz', pets); await saveRule(db, 'racao', 'outros')
    await setOverride(db, 'fp-1', pets)
    await linhaPets(pets)
    await deleteCategory(db, pets, 'outros')
    const d = await loadGastos(db)
    expect(d.overrides).toEqual({ 'fp-1': 'outros' })
    expect(d.rules.map(r => [r.pattern, r.categoryId])).toEqual([['petz', 'outros'], ['racao', 'outros']])
    expect((await loadOrcamento(db)).lines.map(l => l.categoryId)).toEqual(['outros'])
  })
  test('deleteCategory leva a meta junto sem passar por cima da do destino; sem destino a meta some', async () => {
    const pets = await saveCategory(db, 'Pets', true), gatos = await saveCategory(db, 'Gatos', true)
    await saveGoals(db, '2026-10', [{ key: `cat:${pets}`, amountCents: 100 }, { key: 'cat:outros', amountCents: 7 }])
    await saveGoals(db, '2026-11', [{ key: `cat:${pets}`, amountCents: 200 }, { key: `cat:${gatos}`, amountCents: 3 }])
    await deleteCategory(db, pets, 'outros')
    await deleteCategory(db, gatos, null)
    expect((await loadOrcamento(db)).goals).toEqual([{ month: '2026-10', key: 'cat:outros', amountCents: 7 }, { month: '2026-11', key: 'cat:outros', amountCents: 200 }])
  })
  test('deleteCategory sem destino tira as escolhas e deixa a linha do orçamento sem categoria', async () => {
    const pets = await saveCategory(db, 'Pets', true)
    await saveRule(db, 'petz', pets); await setOverride(db, 'fp-1', pets)
    await linhaPets(pets)
    await deleteCategory(db, pets, null)
    const d = await loadGastos(db)
    expect([d.overrides, d.rules]).toEqual([{}, []])
    expect((await loadOrcamento(db)).lines.map(l => [l.name, l.categoryId])).toEqual([['Ração', null]])
  })
  test('regra repetida substitui a categoria; deleteRule', async () => {
    await saveRule(db, 'uber', 'transporte')
    await saveRule(db, 'uber', 'viagem')
    const { rules } = await loadGastos(db)
    expect(rules).toHaveLength(1)
    expect(rules[0]).toMatchObject({ pattern: 'uber', categoryId: 'viagem' })
    await deleteRule(db, rules[0].id)
    expect((await loadGastos(db)).rules).toHaveLength(0)
  })
  test('assinaturas dispensadas e itens da Pluggy', async () => {
    await dismissSubscription(db, 'netflix'); await dismissSubscription(db, 'netflix')
    await savePluggyItem(db, 'it1', 'Meu banco'); await savePluggyItem(db, 'it1', 'Outro')
    let d = await loadGastos(db)
    expect(d.dismissed).toEqual(['netflix'])
    expect(d.pluggyItems).toEqual([{ itemId: 'it1', label: 'Outro' }])
    await deletePluggyItem(db, 'it1')
    d = await loadGastos(db)
    expect(d.pluggyItems).toEqual([])
  })
})

describe('migração', () => {
  test('banco v1 recebe a 002 no createLegacySqliteDb', async () => {
    const path = tmpPath('v1.db')
    const d = new DatabaseSync(path)
    d.exec(readFileSync(new URL('../../scripts/import-local/legacy-sql/001_init.sql', import.meta.url), 'utf8'))
    d.close()
    const migrado = createLegacySqliteDb(path)
    expect((await migrado.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'"))[0].value).toBe('22')
    expect(await migrado.select('SELECT count(*) AS n FROM categories')).toEqual([{ n: 17 }])
  })
})

test('nome do titular vai para o meta e volta no loadGastos', async () => {
  expect((await loadGastos(db)).ownerNames).toEqual([])
  await saveOwnerNames(db, ['Ana Teste', 'ANA T S'])
  await saveOwnerNames(db, ['Ana Teste'])
  expect((await loadGastos(db)).ownerNames).toEqual(['Ana Teste'])
})

test('empresa do titular vai para o meta e volta no loadGastos', async () => {
  expect((await loadGastos(db)).companyNames).toEqual([])
  await saveCompanyNames(db, ['Ana Teste Odontologia', '11.222.333/0001-81'])
  expect((await loadGastos(db)).companyNames).toEqual(['Ana Teste Odontologia', '11.222.333/0001-81'])
})

test('migração 005: categoria da Pluggy é gravada e lida', async () => {
  const id = await upsertAccount(db, { source: 'pluggy', externalId: 'pluggy:a', institution: 'Banco', name: 'Conta', kind: 'conta', number: null, itemId: 'it', lastSyncAt: null })
  await replaceWindow(db, id, '2026-01-01', [{ date: '2026-10-01', description: 'Mercado', amountCents: -100, pending: false, installment: null, operationType: null, fingerprint: 'f', sourceKey: 's', pluggyCategory: 'Groceries' }])
  expect((await loadGastos(db)).txns[0].pluggyCategory).toBe('Groceries')
})

test('remover o banco leva os investimentos lidos dele junto', async () => {
  const db = await createTestDb()
  await savePluggyItem(db, 'it1', 'Banco Exemplo')
  await replaceBankInvestments(db, 'it1', [{ id: 'i1', itemId: 'it1', name: 'RDB Exemplo', type: 'FIXED_INCOME', subtype: 'RDB', balanceCents: 100, costCents: null, fetchedAt: '2026-10-30T12:00:00Z' }])
  await deletePluggyItem(db, 'it1')
  expect((await loadAll(db)).bankInvestments).toEqual([])
})

describe('plano, subcategorias e assinaturas confirmadas', () => {
  test('plan_kind grava e volta ao automático (coluna da migração 023)', async () => {
    await setCategoryPlanKind(db, 'lazer', 'guardado')
    expect((await loadGastos(db)).categories.find(c => c.id === 'lazer')?.planKind).toBe('guardado')
    await setCategoryPlanKind(db, 'lazer', null)
    expect((await loadGastos(db)).categories.find(c => c.id === 'lazer')?.planKind).toBeNull()
  })
  test('sub fica dentro da categoria, um nível só, e volta ao primeiro nível quando o pai é apagado', async () => {
    const pai = await saveCategory(db, 'Pets', true)
    const sub = await saveCategory(db, 'Ração', true)
    await setCategoryParent(db, sub, pai)
    await setCategoryParent(db, 'mercado', 'alimentacao')
    const cats = (await loadGastos(db)).categories
    expect(cats.find(c => c.id === sub)?.parentId).toBe(pai)
    expect(cats.find(c => c.id === 'mercado')?.parentId).toBe('alimentacao')
    await expect(setCategoryParent(db, pai, 'lazer')).rejects.toThrow() // Pets tem sub
    await expect(setCategoryParent(db, 'lazer', sub)).rejects.toThrow() // Ração já é sub
    await deleteCategory(db, pai, null)
    expect((await loadGastos(db)).categories.find(c => c.id === sub)?.parentId).toBeNull()
    await setCategoryParent(db, 'mercado', null)
    expect((await loadGastos(db)).categories.find(c => c.id === 'mercado')?.parentId).toBeNull()
  })
  test('apelido e compra quitada: gravam por chave, somam ao que havia e voltam atrás', async () => {
    await saveAlias(db, ['amazonprimebr', 'amazon'], ' Prime ')
    await saveAlias(db, ['melimais'], 'Meli+')
    await setPurchasesPaidOff(db, ['parc:a', 'parc:b'], '2026-12-25')
    expect(await loadGastos(db)).toMatchObject({ aliases: { amazonprimebr: 'Prime', amazon: 'Prime', melimais: 'Meli+' }, paidOff: { 'parc:a': '2026-12-25', 'parc:b': '2026-12-25' } })
    await saveAlias(db, ['amazonprimebr', 'amazon'], '  ')
    await setPurchasesPaidOff(db, ['parc:a', 'parc:b'], null)
    expect(await loadGastos(db)).toMatchObject({ aliases: { melimais: 'Meli+' }, paidOff: {} })
  })

  test('cancelar com a lista velha da tela não desfaz o cancelamento feito em outro aparelho', async () => {
    const velha = (await loadGastos(db)).canceledSubs
    await setSubscriptionCanceled(db, velha, 'c1|a', '2026-12-01')
    await setSubscriptionCanceled(db, velha, 'c1|b', '2026-12-02')
    expect((await loadGastos(db)).canceledSubs).toEqual({ 'c1|a': '2026-12-01', 'c1|b': '2026-12-02' })
    await setSubscriptionCanceled(db, {}, 'c1|a', null)
    expect((await loadGastos(db)).canceledSubs).toEqual({ 'c1|b': '2026-12-02' })
  })

  test('config quebrada no meta cai no padrão, sem derrubar o resto', async () => {
    await saveOwnerNames(db, ['Ana Teste']); await saveAlias(db, ['amazon'], 'Prime')
    await db.execute("UPDATE meta SET value = '{quebrado' WHERE key = 'gastos.titular'")
    await db.execute("UPDATE meta SET value = '[]' WHERE key = 'gastos.apelidos'")
    expect(await loadGastos(db)).toMatchObject({ ownerNames: [], aliases: {} })
  })

  test('valor informado da assinatura grava e volta atrás', async () => {
    await setSubscriptionPrice(db, 'c1|spotify', { cents: 2390, day: '2026-12-25' })
    expect((await loadGastos(db)).subPrices).toEqual({ 'c1|spotify': { cents: 2390, day: '2026-12-25' } })
    await setSubscriptionPrice(db, 'c1|spotify', null)
    expect((await loadGastos(db)).subPrices).toEqual({})
  })

  test('assinatura adicionada à mão grava, edita e apaga', async () => {
    const tim = { name: 'TIM', terms: ['tim'], cents: 14499, day: '2026-12-25', due: '2027-01-07', period: 'mensal' as const }
    await saveManualSubscription(db, 'manual:1', { ...tim, cents: 1 })
    await saveManualSubscription(db, 'manual:1', tim)
    expect((await loadGastos(db)).manualSubs).toEqual({ 'manual:1': tim })
    await saveManualSubscription(db, 'manual:1', null)
    expect((await loadGastos(db)).manualSubs).toEqual({})
  })

  test('confirmSubscription guarda a assinatura uma vez', async () => {
    await confirmSubscription(db, 'c1|spotify')
    await confirmSubscription(db, 'c1|spotify')
    expect((await loadGastos(db)).confirmedSubs).toEqual(['c1|spotify'])
  })
})
