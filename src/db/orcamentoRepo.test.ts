import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test } from 'vitest'
import { createLegacySqliteDb, createTestDb, tmpPath, type Db } from './testDb'
import { deleteCategory, loadGastos, saveCategory, setCategoryPlanKind } from './gastosRepo'
import { DEFAULT_PJ, FIXAS_PADRAO, addLines, deleteOverride, loadPlano, resetPlano, saveOverride, saveTarget, applySource, deleteMonth, saveFixedCategories, saveReservaLinks, saveReservas, saveGoals, createMonth, deleteLine, deleteSource, dismissSuggestion, loadOrcamento, saveLine, saveSource, savePotes } from './orcamentoRepo'

let db: Db
beforeEach(async () => { db = await createTestDb() })

const linha = (name: string, extra = {}) => ({ kind: 'saida' as const, name, amountCents: 1000, recurring: true, position: 0, categoryId: null, installmentCurrent: null, installmentTotal: null, sourceId: null, grupo: null, sourceKey: null, ...extra })
const fonte = (name: string, extra = {}) => ({ name, kind: 'pj' as const, grossCents: 1_000_000, ...DEFAULT_PJ, netCents: null, dependents: 0, sourceKey: null, ...extra })

describe('meses', () => {
  test('createMonth grava mês e linhas; repetir devolve ja-existe sem duplicar', async () => {
    expect(await createMonth(db, '2026-03', [linha('A', { position: 0 }), linha('B', { position: 1 })])).toBe('criado')
    expect(await createMonth(db, '2026-03', [linha('C')])).toBe('ja-existe')
    const d = await loadOrcamento(db)
    expect(d.months).toEqual(['2026-03'])
    expect(d.lines.map(l => l.name)).toEqual(['A', 'B'])
    expect(d.lines[0]).toMatchObject({ month: '2026-03', recurring: true, categoryId: null })
  })
  test('createMonth com linha inválida não deixa mês pela metade', async () => {
    await expect(createMonth(db, '2026-03', [linha('A', { sourceKey: 'k' }), linha('B', { sourceKey: 'k' })])).rejects.toThrow()
    expect((await loadOrcamento(db)).months).toEqual([])
  })
  test('meses em ordem crescente', async () => {
    await createMonth(db, '2026-05', []); await createMonth(db, '2026-04', [])
    expect((await loadOrcamento(db)).months).toEqual(['2026-04', '2026-05'])
  })
})

describe('linhas', () => {
  test('a mesma assinatura aceita em dois meses não colide (chave por mês)', async () => {
    await saveLine(db, { month: '2026-10', ...linha('Streaming', { sourceKey: 'sub:c1|streaming@2026-10' }) })
    await saveLine(db, { month: '2026-11', ...linha('Streaming', { sourceKey: 'sub:c1|streaming@2026-11' }) })
    expect((await loadOrcamento(db)).lines.map(l => l.sourceKey)).toEqual(['sub:c1|streaming@2026-10', 'sub:c1|streaming@2026-11'])
  })
  test('saveLine sem id vai para o fim do mês, com id atualiza', async () => {
    await createMonth(db, '2026-03', [linha('A')])
    const id = await saveLine(db, { ...linha('B'), month: '2026-03', position: 99 })
    await saveLine(db, { ...linha('B2', { amountCents: 5, recurring: false, position: 1 }), month: '2026-03', id })
    const { lines } = await loadOrcamento(db)
    expect(lines.map(l => [l.name, l.position])).toEqual([['A', 0], ['B2', 1]])
    expect(lines[1]).toMatchObject({ amountCents: 5, recurring: false })
  })
  test('saveLine em mês inexistente cria o mês', async () => {
    await saveLine(db, { ...linha('A'), month: '2026-07' })
    expect((await loadOrcamento(db)).months).toEqual(['2026-07'])
  })
  test('deleteLine remove', async () => {
    const id = await saveLine(db, { ...linha('A'), month: '2026-07' })
    await deleteLine(db, id)
    expect((await loadOrcamento(db)).lines).toEqual([])
  })
  test('apagar categoria deixa categoryId nulo', async () => {
    await saveLine(db, { ...linha('A', { categoryId: 'mercado' }), month: '2026-07' })
    await db.execute("DELETE FROM categories WHERE id = 'mercado'")
    expect((await loadOrcamento(db)).lines[0].categoryId).toBeNull()
  })
  test('source_key repetido é recusado', async () => {
    await saveLine(db, { ...linha('A', { sourceKey: 'x' }), month: '2026-07' })
    await expect(saveLine(db, { ...linha('B', { sourceKey: 'x' }), month: '2026-07' })).rejects.toThrow()
  })
})

describe('config e dispensas', () => {
  test('fontes: salva, edita (sem mudar sourceKey), ordena por nome', async () => {
    expect((await loadOrcamento(db)).sources).toEqual([])
    const b = await saveSource(db, fonte('Bravo', { sourceKey: 'k' }))
    const a = await saveSource(db, fonte('Alfa', { kind: 'fixo', grossCents: null, netCents: 500_000 }))
    await saveSource(db, { ...fonte('Bravo 2', { sourceKey: 'outra' }), id: b })
    const { sources } = await loadOrcamento(db)
    expect(sources.map(s => [s.id, s.name, s.kind, s.netCents, s.sourceKey])).toEqual([[a, 'Alfa', 'fixo', 500_000, null], [b, 'Bravo 2', 'pj', null, 'k']])
    expect(sources[1]).toMatchObject({ grossCents: 1_000_000, ...DEFAULT_PJ })
  })
  test('apagar fonte deixa a linha com sourceId nulo e valor intacto', async () => {
    const s = await saveSource(db, fonte('F'))
    await saveLine(db, { ...linha('Renda', { sourceId: s, amountCents: 777 }), month: '2026-07' })
    expect((await loadOrcamento(db)).lines[0].sourceId).toBe(s)
    await deleteSource(db, s)
    const o = await loadOrcamento(db)
    expect(o.sources).toEqual([])
    expect(o.lines[0]).toMatchObject({ sourceId: null, amountCents: 777 })
  })
  test('applySource muda só meses >= fromMonth e só linhas da fonte', async () => {
    const s = await saveSource(db, fonte('F'))
    for (const m of ['2026-05', '2026-06', '2026-07']) await saveLine(db, { ...linha('R', { sourceId: s }), month: m })
    await saveLine(db, { ...linha('Outra'), month: '2026-07' })
    expect(await applySource(db, s, '2026-06', 4242)).toBe(2)
    expect((await loadOrcamento(db)).lines.map(l => [l.month, l.name, l.amountCents])).toEqual([['2026-05', 'R', 1000], ['2026-06', 'R', 4242], ['2026-07', 'R', 4242], ['2026-07', 'Outra', 1000]])
  })
  test('dismissSuggestion é idempotente', async () => {
    await dismissSuggestion(db, '2026-03', 'k'); await dismissSuggestion(db, '2026-03', 'k')
    expect((await loadOrcamento(db)).dismissed).toEqual([{ month: '2026-03', key: 'k' }])
  })
})

describe('migração', () => {
  test('banco v12 recebe a 013: fonte PJ igual, DAS zerado, vínculo das linhas mantido e MEI aceito', async () => {
    const path = tmpPath('v12.db')
    const d = new DatabaseSync(path)
    for (const f of ['001_init.sql', '002_gastos.sql', '003_orcamento.sql', '004_fontes_renda.sql', '005_categoria_pluggy.sql', '006_categoria_visual.sql', '007_fonte_clt.sql', '008_cadastro_ir.sql', '009_renda_fixa_cripto.sql', '010_aportado_manual.sql', '011_etf_renda_fixa.sql', '012_aportado_cripto.sql']) d.exec(readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))
    d.exec(`INSERT INTO income_sources (id, name, kind, gross_cents, pro_labore_pct, irpj_pct, inss_pct, contabilidade_cents, outros_cents, net_cents, source_key, dependents)
      VALUES ('s1', 'Empresa Exemplo', 'pj', 1000000, 28, 6, 11, 30000, 0, NULL, 'k1', 0);
      INSERT INTO budget_months VALUES ('2026-01');
      INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, source_id) VALUES ('l1', '2026-01', 'entrada', 'Salário', 879200, 1, 0, 's1')`)
    d.close()
    const migrado = await createLegacySqliteDb(path)
    await migrado.execute('ALTER TABLE budget_lines ADD COLUMN updated_by TEXT') // o legado não tem a coluna da nuvem; o SELECT do repo a lê
    const o = await loadOrcamento(migrado)
    expect(o.lines[0].sourceId).toBe('s1')
    expect(o.sources[0]).toEqual({ id: 's1', name: 'Empresa Exemplo', kind: 'pj', grossCents: 1000000, proLaborePct: 28, irpjPct: 6, inssPct: 11, contabilidadeCents: 30000, outrosCents: 0, dasCents: 0, netCents: null, sourceKey: 'k1', dependents: 0 })
    const id = await saveSource(migrado, fonte('MEI', { kind: 'mei', proLaborePct: 0, irpjPct: 0, inssPct: 0, dasCents: 7600 }))
    expect((await loadOrcamento(migrado)).sources.find(x => x.id === id)).toMatchObject({ kind: 'mei', dasCents: 7600 })
  })
  test('banco v6 recebe a 007: aceita CLT e as linhas continuam ligadas às fontes', async () => {
    const path = tmpPath('v6.db')
    const d = new DatabaseSync(path)
    for (const f of ['001_init.sql', '002_gastos.sql', '003_orcamento.sql', '004_fontes_renda.sql', '005_categoria_pluggy.sql', '006_categoria_visual.sql']) d.exec(readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))
    d.exec(`INSERT INTO income_sources (id, name, kind, gross_cents, pro_labore_pct, irpj_pct, inss_pct, contabilidade_cents, outros_cents, net_cents, source_key)
      VALUES ('s1', 'Empresa Exemplo', 'pj', 1000000, 28, 6, 11, 0, 0, NULL, NULL);
      INSERT INTO budget_months VALUES ('2026-01');
      INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, source_id) VALUES ('l1', '2026-01', 'entrada', 'Salário', 900000, 1, 0, 's1')`)
    d.close()
    const migrado = await createLegacySqliteDb(path)
    await migrado.execute('ALTER TABLE budget_lines ADD COLUMN updated_by TEXT') // o legado não tem a coluna da nuvem; o SELECT do repo a lê
    const o = await loadOrcamento(migrado)
    expect(o.lines[0].sourceId).toBe('s1')
    expect(o.sources[0]).toMatchObject({ id: 's1', kind: 'pj', grossCents: 1000000, dependents: 0 })
    const id = await saveSource(migrado, { name: 'Emprego', kind: 'clt', grossCents: 500000, netCents: null, dependents: 1, sourceKey: null, ...DEFAULT_PJ })
    expect((await loadOrcamento(migrado)).sources.find(x => x.id === id)).toMatchObject({ kind: 'clt', dependents: 1 })
  })
  test('banco v3 recebe a 004 e leva a pj_gross_cents embora', async () => {
    const path = tmpPath('v3.db')
    const d = new DatabaseSync(path)
    for (const f of ['001_init.sql', '002_gastos.sql', '003_orcamento.sql']) d.exec(readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))
    d.exec("INSERT INTO meta (key, value) VALUES ('orcamento.pj', '{}'); INSERT INTO budget_months VALUES ('2026-01'); INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, pj_gross_cents) VALUES ('l', '2026-01', 'entrada', 'R', 99, 1, 0, 5)")
    d.close()
    const migrado = await createLegacySqliteDb(path)
    await migrado.execute('ALTER TABLE budget_lines ADD COLUMN updated_by TEXT') // o legado não tem a coluna da nuvem; o SELECT do repo a lê
    expect((await migrado.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'"))[0].value).toBe('22')
    expect(await migrado.select("SELECT 1 FROM meta WHERE key = 'orcamento.pj'")).toEqual([])
    expect((await loadOrcamento(migrado)).lines[0]).toMatchObject({ amountCents: 99, sourceId: null })
  })
  test('banco v2 recebe a 003 e a 004 no createTestDb', async () => {
    const path = tmpPath('v2.db')
    const d = new DatabaseSync(path)
    for (const f of ['001_init.sql', '002_gastos.sql']) d.exec(readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))
    d.close()
    const migrado = await createLegacySqliteDb(path)
    await migrado.execute('ALTER TABLE budget_lines ADD COLUMN updated_by TEXT') // o legado não tem a coluna da nuvem; o SELECT do repo a lê
    expect((await migrado.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'"))[0].value).toBe('22')
    expect((await loadOrcamento(migrado)).months).toEqual([])
  })
  test('014 e 015: saída antiga ganha bloco pelo palpite (um teto por categoria; fatura e moradia são fixo), teto e meta viram metas; entrada fica sem; grupo novo é gravado e lido', async () => {
    const path = tmpPath('v13.db')
    const d = new DatabaseSync(path)
    for (const f of ['001_init.sql', '002_gastos.sql', '003_orcamento.sql', '004_fontes_renda.sql', '005_categoria_pluggy.sql', '006_categoria_visual.sql', '007_fonte_clt.sql', '008_cadastro_ir.sql', '009_renda_fixa_cripto.sql', '010_aportado_manual.sql', '011_etf_renda_fixa.sql', '012_aportado_cripto.sql', '013_fonte_mei.sql']) d.exec(readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))
    d.exec(`INSERT INTO budget_months VALUES ('2026-01'), ('2026-02'), ('2026-03');
      INSERT INTO accounts (id, source, external_id, institution, name, kind) VALUES ('c1', 'arquivo', 'x', 'Banco Laranja', 'Conta', 'conta');
      INSERT INTO transactions (id, account_id, date, description, amount_cents, pending, fingerprint, source_key) VALUES ('t1', 'c1', '2026-01-05', 'LOJA', -100, 0, 'fp', 'sk');
      INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, category_id, installment_current, installment_total, source_key) VALUES
      ('v3', '2026-02', 'saida', 'Lazer', 300, 1, 0, 'lazer', NULL, NULL, NULL),
      ('e', '2026-01', 'entrada', 'Salário', 1, 1, 0, NULL, NULL, NULL, NULL),
      ('m', '2026-01', 'saida', 'Aporte', 1, 1, 1, 'investimento', NULL, NULL, NULL),
      ('v', '2026-01', 'saida', 'Mercado', 150, 1, 2, 'mercado', NULL, NULL, NULL),
      ('v2', '2026-01', 'saida', 'Feira', 20, 1, 3, 'mercado', NULL, NULL, NULL),
      ('s', '2026-01', 'saida', 'Streaming', 999, 1, 4, 'mercado', NULL, NULL, 'sub:c1|x@2026-01'),
      ('p', '2026-01', 'saida', 'Loja', 999, 1, 5, 'mercado', 2, 5, NULL),
      ('a', '2026-01', 'saida', 'Aluguel', 1, 1, 6, 'moradia', NULL, NULL, NULL),
      ('t', '2026-01', 'saida', 'Fatura', 1, 1, 7, 'pagamento-de-fatura', NULL, NULL, NULL),
      ('f', '2026-01', 'saida', 'Avulso', 1, 1, 8, NULL, NULL, NULL, NULL)`)
    d.close()
    const migrado = await createLegacySqliteDb(path)
    await migrado.execute('ALTER TABLE budget_lines ADD COLUMN updated_by TEXT') // o legado não tem a coluna da nuvem; o SELECT do repo a lê
    // a 015 leva o teto do mês com lançamento (v) e a meta (m) para budget_goals; sem lançamento (fevereiro) o teto vira custo à mão;
    // nos meses planejados depois, a meta que sumiu fica desligada em vez de voltar
    const o = await loadOrcamento(migrado)
    expect(Object.fromEntries(o.lines.map(l => [l.id, l.grupo]))).toEqual({ v3: 'fixo', e: null, v2: 'fixo', s: 'fixo', p: 'fixo', a: 'fixo', t: 'fixo', f: 'fixo' })
    expect(o.goals).toEqual([
      { month: '2026-01', key: 'cat:mercado', amountCents: 150 }, { month: '2026-01', key: 'investir', amountCents: 1 },
      { month: '2026-02', key: 'cat:mercado', amountCents: null }, { month: '2026-02', key: 'investir', amountCents: null },
      { month: '2026-03', key: 'cat:mercado', amountCents: null }, { month: '2026-03', key: 'investir', amountCents: null },
    ])
    const id = await saveLine(migrado, { month: '2026-01', ...linha('Novo', { grupo: 'variavel' }) })
    await saveLine(migrado, { month: '2026-01', ...linha('Sem grupo') })
    const ls = (await loadOrcamento(migrado)).lines
    expect([ls.find(l => l.id === id)?.grupo, ls.find(l => l.name === 'Sem grupo')?.grupo]).toEqual(['variavel', 'fixo'])
  })
  test('saveGoals: grava a partir do mês, regrava a mesma chave e desliga com null', async () => {
    await saveGoals(db, '2026-03', [{ key: 'investir', amountCents: 500 }, { key: 'cat:mercado', amountCents: 100 }])
    await saveGoals(db, '2026-03', [{ key: 'investir', amountCents: 700 }])
    await saveGoals(db, '2026-05', [{ key: 'cat:mercado', amountCents: null }])
    expect((await loadOrcamento(db)).goals).toEqual([
      { month: '2026-03', key: 'cat:mercado', amountCents: 100 }, { month: '2026-03', key: 'investir', amountCents: 700 }, { month: '2026-05', key: 'cat:mercado', amountCents: null },
    ])
    await expect(saveGoals(db, '2026-05', [{ key: 'qualquer', amountCents: 1 }])).rejects.toThrow()
  })
  test('categorias fixas: padrão sem escolha; a escolha fica gravada', async () => {
    expect((await loadOrcamento(db)).fixedCategories).toEqual(FIXAS_PADRAO)
    await saveFixedCategories(db, ['moradia'])
    await saveFixedCategories(db, ['moradia', 'pet'])
    expect((await loadOrcamento(db)).fixedCategories).toEqual(['moradia', 'pet'])
  })
  test('reservas: nenhuma até marcar; a escolha fica gravada', async () => {
    expect((await loadOrcamento(db)).reservas).toEqual([])
    await saveReservas(db, ['rdb'])
    expect((await loadOrcamento(db)).reservas).toEqual(['rdb'])
    await saveReservaLinks(db, { rdb: ['inv-1', 'inv-2'] })
    expect((await loadOrcamento(db)).reservaLinks).toEqual({ rdb: ['inv-1', 'inv-2'] })
    await db.execute("UPDATE meta SET value = '{\"rdb\":\"inv-1\"}' WHERE key = 'orcamento.reservaLinks'") // formato antigo, um só
    expect((await loadOrcamento(db)).reservaLinks).toEqual({ rdb: ['inv-1'] })
  })
})

describe('excluir mês e copiar para mês vazio', () => {
  test('deleteMonth apaga o mês, as linhas e as sugestões descartadas dele; os outros meses ficam', async () => {
    await createMonth(db, '2026-10', [linha('Aluguel')])
    await createMonth(db, '2026-11', [linha('Luz'), linha('Água')])
    await dismissSuggestion(db, '2026-11', 'sub:x@2026-11')
    await deleteMonth(db, '2026-11')
    const d = await loadOrcamento(db)
    expect(d.months).toEqual(['2026-10'])
    expect(d.lines.map(l => l.name)).toEqual(['Aluguel'])
    expect(d.dismissed).toEqual([])
  })
  test('addLines põe as linhas num mês que já existe (vazio) sem recriar', async () => {
    await createMonth(db, '2026-11', [])
    await addLines(db, '2026-11', [linha('Luz'), linha('Água', { position: 1 })])
    expect((await loadOrcamento(db)).lines.map(l => [l.month, l.name])).toEqual([['2026-11', 'Luz'], ['2026-11', 'Água']])
  })
})

describe('orçamento automático (migração 20261224000100)', () => {
  let reserva = ''
  const comAuto = async () => {
    const d = await createTestDb()
    reserva = await saveCategory(d, 'Reserva', false)
    return d
  }
  const ov = (extra = {}) => ({ key: 'var:mercado', fromMonth: '2026-12', onlyMonth: false, removed: false, amountCents: 100, name: 'Mercado', categoryId: 'mercado', bloco: 'variavel' as const, ...extra })

  test('categorias ganham plan_kind vazio e gravável', async () => {
    const d = await comAuto()
    expect(await d.select(`SELECT plan_kind AS "planKind" FROM categories WHERE id = ?`, [reserva])).toEqual([{ planKind: null }])
    await setCategoryPlanKind(d, reserva, 'guardado')
    expect((await loadGastos(d)).categories.find(c => c.id === reserva)?.planKind).toBe('guardado')
  })

  test('ajuste valendo apaga os valendo depois dele; "só este mês" convive', async () => {
    const d = await comAuto()
    await saveOverride(d, ov({ fromMonth: '2027-02', amountCents: 300 }))
    await saveOverride(d, ov({ fromMonth: '2027-01', onlyMonth: true, amountCents: 200 }))
    await saveOverride(d, ov({ amountCents: 100 }))
    await saveOverride(d, ov({ amountCents: 150 })) // mesma chave: atualiza, não duplica
    expect((await loadPlano(d)).overrides.map(o => [o.fromMonth, o.onlyMonth, o.amountCents])).toEqual([['2026-12', false, 150], ['2027-01', true, 200]])
    await deleteOverride(d, { key: 'var:mercado', fromMonth: '2027-01', onlyMonth: true })
    expect((await loadPlano(d)).overrides).toHaveLength(1)
  })

  test('voltar ao automático apaga do mês em diante e grava o neutro', async () => {
    const d = await comAuto()
    await saveOverride(d, ov({ fromMonth: '2026-10' }))
    await saveOverride(d, ov({ key: 'manual:1', fromMonth: '2026-12', bloco: 'fixo' }))
    await resetPlano(d, { deleteFrom: '2026-12', add: [{ ...ov(), amountCents: null, name: null, categoryId: null, bloco: null }] })
    expect((await loadPlano(d)).overrides.map(o => [o.key, o.fromMonth, o.amountCents])).toEqual([['var:mercado', '2026-10', 100], ['var:mercado', '2026-12', null]])
  })

  test('objetivo guarda e tira o total; some com a categoria', async () => {
    const d = await comAuto()
    await saveTarget(d, reserva, 2400000)
    await saveTarget(d, reserva, 2500000)
    expect((await loadPlano(d)).targets).toEqual({ [reserva]: 2500000 })
    await saveTarget(d, reserva, null)
    expect((await loadPlano(d)).targets).toEqual({})
    await saveTarget(d, reserva, 100)
    await deleteCategory(d, reserva, null)
    expect((await loadPlano(d)).targets).toEqual({})
  })
})

describe('potes', () => {
  test('vazio, ida e volta, pote desconhecido e JSON inválido', async () => {
    expect((await loadPlano(db)).potes).toEqual({})
    await savePotes(db, { a: 'metas' })
    await savePotes(db, { a: 'conforto', b: 'prazeres' })
    expect((await loadPlano(db)).potes).toEqual({ a: 'conforto', b: 'prazeres' })
    await db.execute("UPDATE meta SET value = ? WHERE key = 'orcamento.potes'", ['{"a":"metas","b":"viagem"}'])
    expect((await loadPlano(db)).potes).toEqual({ a: 'metas' })
    await db.execute("UPDATE meta SET value = '{x' WHERE key = 'orcamento.potes'")
    expect((await loadPlano(db)).potes).toEqual({})
  })
})
