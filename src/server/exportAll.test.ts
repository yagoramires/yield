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
  const out = await exportAll(db)
  expect(Object.keys(out).sort()).toEqual([...DATA_TABLES].sort())
  expect(out.categories.length).toBeGreaterThan(0) // as 17 padrão do cadastro
  expect(out.categories.every(r => (r as { owner_id: string }).owner_id !== undefined)).toBe(true)
})
