import { describe, expect, it } from 'vitest'
import { createLegacySqliteDb, createTestDb } from '../../src/db/testDb'
import { buildImport } from './build.ts'

describe('buildImport', () => {
  it('leva o SQLite legado para o Postgres sem colidir com o seed', async () => {
    const src = createLegacySqliteDb()
    await src.execute("UPDATE categories SET color = '#123456' WHERE id = 'lazer'")
    await src.execute("INSERT INTO categories (id, name, counts_as_spending, builtin) VALUES ('pets', 'Pets', 1, 0), ('zeta', 'Zeta', 1, 0)")
    await src.execute("INSERT INTO accounts (id, source, external_id, institution, name, kind) VALUES ('a1', 'arquivo', 'e1', 'Nu', 'Conta', 'conta')")
    for (const i of [1, 2, 3]) await src.execute(`INSERT INTO transactions (id, account_id, date, description, amount_cents, pending, fingerprint, source_key) VALUES ('t${i}', 'a1', '2026-01-0${i}', 'x', -${i}00, 0, 'f${i}', 's${i}')`)
    await src.execute("INSERT INTO notes (id, number, broker, trade_date, settle_date, source) VALUES ('n1', '1', 'XP', '2026-01-02', '2026-01-04', 'manual')")
    await src.execute("INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES ('tr1', 'n1', 1, 'C', 'Ação', 'PETR4', 0.9, 3000, 5, 0)")
    await src.execute("INSERT INTO meta (key, value) VALUES ('orcamento.x', 'y')")

    const stmts = await buildImport(src)
    const dst = await createTestDb()
    for (const s of stmts) await dst.execute(s)

    const n = async (t: string) => (await dst.select<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`))[0].n
    expect([await n('categories'), await n('accounts'), await n('transactions'), await n('notes'), await n('trades')]).toEqual([19, 1, 3, 1, 1])
    expect(await dst.select("SELECT color FROM categories WHERE id = 'lazer'")).toEqual([{ color: '#123456' }])
    expect((await dst.select<{ id: string }>('SELECT id FROM categories ORDER BY row_seq DESC LIMIT 2')).map(r => r.id)).toEqual(['zeta', 'pets'])
    expect(await dst.select("SELECT key FROM meta WHERE key IN ('schema_version', 'app')")).toEqual([])
    expect(await n('meta')).toBe(1)
    // inserir depois do import segue funcionando (sequences de row_seq)
    await dst.execute("INSERT INTO trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) VALUES ('tr2', 'n1', 2, 'V', 'Ação', 'PETR4', 1, 1, 0, 0)")
    expect(await n('trades')).toBe(2)
  })
})
