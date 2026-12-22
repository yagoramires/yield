// SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… OWNER_ID=… node scripts/import-local/import.ts <yield.db> [--force]
import { DatabaseSync } from 'node:sqlite'
import { createClient } from '@supabase/supabase-js'
import type { Db } from '../../src/db/db.ts'
import { buildImport } from './build.ts'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OWNER_ID } = process.env
const [path] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const force = process.argv.includes('--force')
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !OWNER_ID || !path) {
  console.error('uso: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… OWNER_ID=… node scripts/import-local/import.ts <yield.db> [--force]')
  process.exit(1)
}

const sqlite = new DatabaseSync(path, { readOnly: true })
const src: Db = {
  select: async <T>(sql: string) => sqlite.prepare(sql).all() as T[],
  execute: async () => { throw new Error('origem é somente leitura') },
  close: async () => { sqlite.close() },
}
// sem sub nas claims: acesso de serviço ancorado no OWNER_ID passado à RPC
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const rpc = async (fn: 'yield_select' | 'yield_execute', q: string) => {
  const { data, error } = await sb.rpc(fn, { owner: OWNER_ID, q })
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}

if (!force) {
  // categorias (seed) e meta não contam; qualquer coisa a mais indica import anterior ou uso real
  const [{ n }] = await rpc('yield_select', 'SELECT (SELECT count(*) FROM transactions) + (SELECT count(*) FROM trades) + (SELECT count(*) FROM notes) AS n')
  if (Number(n) > 0) {
    console.error(`o dono ${OWNER_ID} já tem ${n} transações/trades/notas; use --force para importar mesmo assim`)
    process.exit(1)
  }
}

const counts: Record<string, number> = {}
try {
  for (const q of await buildImport(src)) {
    const t = /^INSERT INTO public\.(\w+)/.exec(q)![1]
    counts[t] = (counts[t] ?? 0) + Number(await rpc('yield_execute', q))
  }
} catch (e) {
  console.table(counts)
  console.error(e)
  console.error('Importação parcial: rode de novo com --force para continuar.')
  process.exit(1)
}
console.table(counts)
await src.close()
