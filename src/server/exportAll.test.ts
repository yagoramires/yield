import { beforeEach, expect, it } from 'vitest'
import { createTestDb, type Db } from '../db/testDb'
import { DATA_TABLES, exportAll } from './exportAll'

let db: Db
beforeEach(async () => { db = await createTestDb() })

it('DATA_TABLES são todas as tabelas com owner_id do schema', async () => {
  const rows = await db.select<{ table_name: string }>(`select distinct c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'owner_id' and t.table_type = 'BASE TABLE'`)
  expect([...DATA_TABLES].sort()).toEqual(rows.map(r => r.table_name).sort())
})

it('exportAll devolve uma chave por tabela, com as linhas do dono', async () => {
  await db.execute(`insert into meta (key, value) values ('k', 'v')`)
  await db.execute(`insert into notes (id, number, broker, trade_date, settle_date, source) values ('n1', '1', 'XP', '2026-01-02', '2026-01-04', 'manual')`)
  await db.execute(`insert into trades (id, note_id, seq, side, asset_type, ticker, qty, price_cents, fees_cents, irrf_cents) values ('t1', 'n1', 1, 'C', 'Ação', 'PETR4', 10, 3000, 0, 0)`)
  await db.execute(`insert into accounts (id, source, external_id, institution, name, kind) values ('a1', 'arquivo', 'e1', 'XP', 'Conta', 'conta')`)
  await db.execute(`insert into transactions (id, account_id, date, description, amount_cents, pending, fingerprint, source_key) values ('x1', 'a1', '2026-01-03', 'Mercado', -500, 0, 'f', 's')`)
  await db.execute(`insert into budget_months (month) values ('2026-01')`)
  await db.execute(`insert into budget_lines (id, month, kind, name, amount_cents, recurring, position) values ('l1', '2026-01', 'saida', 'Aluguel', 100000, 1, 0)`)
  const out = await exportAll(db)
  const ids = (t: string) => out[t].map(r => (r as { id?: string; key?: string }).id ?? (r as { key?: string }).key)
  expect(ids('meta')).toEqual(['k'])
  expect(ids('notes')).toEqual(['n1'])
  expect(ids('trades')).toEqual(['t1'])
  expect(ids('transactions')).toEqual(['x1'])
  expect(ids('budget_lines')).toEqual(['l1'])
  // isolamento entre donos (outro dono não aparece) é do RLS: coberto no pgTAP (cada createTestDb é um banco próprio)
  expect(Object.keys(out).sort()).toEqual([...DATA_TABLES].sort())
  expect(out.categories.length).toBeGreaterThan(0) // as 17 padrão do cadastro
  expect(out.categories.every(r => (r as { owner_id: string }).owner_id !== undefined)).toBe(true)
})
