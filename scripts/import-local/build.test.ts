import { describe, expect, it } from 'vitest'
import { createLegacySqliteDb, createTestDb } from '../../src/db/testDb'
import { buildImport } from './build.ts'

const SEED = [
  "UPDATE categories SET color = '#123456' WHERE id = 'lazer'",
  "INSERT INTO categories (id, name, counts_as_spending, builtin) VALUES ('pets', 'Pets', 1, 0), ('zeta', 'Zeta', 1, 0)",
  "INSERT INTO accounts (id, source, external_id, institution, name, kind) VALUES ('a1', 'arquivo', 'e1', 'Nu', 'Conta', 'conta')",
  ...[1, 2, 3].map(i => `INSERT INTO transactions (id, account_id, date, description, amount_cents, pending, fingerprint, source_key) VALUES ('t${i}', 'a1', '2026-01-0${i}', 'x', -${i}00, 0, 'f${i}', 's${i}')`),
  "INSERT INTO notes (id, number, broker, trade_date, settle_date, source) VALUES ('n1', '1', 'XP', '2026-01-02', '2026-01-04', 'manual')",
  "INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES ('tr1', 'n1', 1, 'C', 'Ação', 'PETR4', 0.9, 3000, 5, 0)",
  "INSERT INTO meta (key, value) VALUES ('orcamento.x', 'y')",
  "INSERT INTO corporate_events (id, kind, ticker, date, qty_delta) VALUES ('ce1', 'bonificacao', 'PETR4', '2026-01-01', 0.5)",
  "INSERT INTO dividends (id, ticker, kind, pay_date, amount_cents, source) VALUES ('d1', 'PETR4', 'JCP', '2026-01-01', 100, 'manual')",
  "INSERT INTO darf_payments (month, paid_at, principal_cents, total_paid_cents) VALUES ('2026-01', '2026-02-01', 10, 11)",
  "INSERT INTO quotes (symbol, price_cents, fetched_at, source) VALUES ('PETR4', 3000, '2026-01-01', 'yahoo')",
  "INSERT INTO manual_assets (id, name, asset_class, updated_at) VALUES ('ma1', 'CDB', 'renda_fixa', '2026-01-01')",
  "INSERT INTO ticker_aliases (spec, ticker) VALUES ('PETR', 'PETR4')",
  "INSERT INTO category_rules (id, pattern, category_id) VALUES ('cr1', 'uber', 'pets')",
  "INSERT INTO category_overrides (fingerprint, category_id) VALUES ('f1', 'zeta')",
  "INSERT INTO subscription_dismissals (merchant_key) VALUES ('netflix')",
  "INSERT INTO pluggy_items (item_id, label) VALUES ('i1', 'Nu')",
  "INSERT INTO budget_months (month) VALUES ('2026-01')",
  "INSERT INTO income_sources (id, name, kind, pro_labore_pct, irpj_pct, inss_pct, contabilidade_cents, outros_cents) VALUES ('is1', 'PJ', 'pj', 0.1, 0.2, 0.3, 0, 0)",
  "INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, category_id, source_id) VALUES ('bl1', '2026-01', 'saida', 'Aluguel', 100, 1, 0, 'pets', 'is1')",
  "INSERT INTO budget_dismissals (month, key) VALUES ('2026-01', 'k')",
  "INSERT INTO issuers (ticker, name, cnpj) VALUES ('PETR4', 'Petrobras', '1')",
  "INSERT INTO brokers (code, name, cnpj) VALUES ('XP', 'XP', '1')",
  "INSERT INTO rf_moves (id, key, product, date, kind, qty, source_key) VALUES ('rm1', 'k', 'p', '2026-01-01', 'aplicacao', 1.5, 'sk')",
  "INSERT INTO rf_positions (key, family, product, indexer, qty, value_cents, as_of) VALUES ('k', 'rf', 'p', 'CDI', 1, 1, '2026-01-01')",
  "INSERT INTO crypto_balances (asset, qty, fetched_at) VALUES ('BTC', 0.25, '2026-01-01')",
  "INSERT INTO budget_goals (month, key, amount_cents) VALUES ('2026-01', 'investir', 5)",
  "INSERT INTO pluggy_investments (id, item_id, name, type, balance_cents, fetched_at) VALUES ('pi1', 'i1', 'n', 't', 1, '2026-01-01')",
  "INSERT INTO possessions (id, kind, name, bought_at, cost_cents) VALUES ('p1', 'casa', 'Casa', '2026-01-01', 1)",
  "INSERT INTO quote_dividends (symbol, sum_12m, last_amount, last_date, fetched_at) VALUES ('PETR4', 1.5, 0.5, '2026-01-01', '2026-01-01')",
  "INSERT INTO asset_segments (symbol, segment, source) VALUES ('PETR4', 'Petróleo', 'manual')",
]
// tabelas com linhas de seed no Postgres além das do fixture: categories (17 padrão + 2)
const EXPECTED: Record<string, number> = { categories: 19, meta: 1 }

async function counts(dst: Awaited<ReturnType<typeof createTestDb>>, tables: string[]) {
  return Object.fromEntries(await Promise.all(tables.map(async t => [t, (await dst.select<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`))[0].n])))
}

describe('buildImport', () => {
  it('leva todas as tabelas do SQLite legado para o Postgres e é repetível', async () => {
    const src = createLegacySqliteDb()
    for (const q of SEED) await src.execute(q)
    const tables = (await src.select<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('ai_insights') AND name NOT LIKE 'sqlite_%'")).map(r => r.name)
    const stmts = await buildImport(src)
    const dst = await createTestDb()
    for (const s of stmts) await dst.execute(s)

    const got = await counts(dst, tables)
    expect(got).toEqual(Object.fromEntries(tables.map(t => [t, EXPECTED[t] ?? 1 + (t === 'transactions' ? 2 : 0)])))
    expect(await dst.select("SELECT color FROM categories WHERE id = 'lazer'")).toEqual([{ color: '#123456' }])
    expect((await dst.select<{ id: string }>('SELECT id FROM categories ORDER BY row_seq DESC LIMIT 2')).map(r => r.id)).toEqual(['zeta', 'pets'])
    expect(await dst.select("SELECT key FROM meta WHERE key IN ('schema_version', 'app')")).toEqual([])
    expect(await dst.select("SELECT qty FROM trades WHERE id = 'tr1'")).toEqual([{ qty: 0.9 }])
    // inserir depois do import segue funcionando (sequences de row_seq)
    await dst.execute("INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES ('tr2', 'n1', 2, 'V', 'Ação', 'PETR4', 1, 1, 0, 0)")
    await dst.execute("DELETE FROM trades WHERE id = 'tr2'")

    // segunda rodada (--force depois de falha parcial) não duplica nem falha
    for (const s of stmts) await dst.execute(s)
    expect(await counts(dst, tables)).toEqual(got)
  })
})
