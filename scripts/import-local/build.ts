import type { Db } from '../../src/db/db.ts'
import { inlineParams } from '../../src/db/inline.ts'

// Pais antes dos filhos (FKs compostas do schema). Nenhuma tabela tem id identity: os ids são texto, então não há setval.
const TABLES = [
  'meta', 'notes', 'trades', 'corporate_events', 'dividends', 'darf_payments', 'quotes', 'manual_assets', 'ticker_aliases',
  'accounts', 'transactions', 'categories', 'category_rules', 'category_overrides', 'subscription_dismissals', 'pluggy_items',
  'budget_months', 'income_sources', 'budget_lines', 'budget_dismissals', 'issuers', 'brokers', 'rf_moves', 'rf_positions',
  'crypto_balances', 'budget_goals', 'pluggy_investments', 'possessions', 'quote_dividends', 'asset_segments',
  'budget_overrides', 'savings_goals',
]
// R8: o perfil novo já nasce com as categorias padrão; o import sobrescreve. meta idem, por segurança.
const UPSERT: Record<string, string> = { categories: 'id', meta: 'key' }
const BATCH = 500

/** Lê o SQLite legado e devolve os INSERTs (já com os parâmetros embutidos) na ordem das FKs. */
export async function buildImport(src: Db): Promise<string[]> {
  const present = (await src.select<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map(r => r.name)
  const unknown = present.filter(t => !TABLES.includes(t) && t !== 'ai_insights' && !t.endsWith('_new') && t !== 'income_sources_nova')
  if (unknown.length) throw new Error(`tabelas sem destino no Supabase: ${unknown.join(', ')}`)
  const out: string[] = []
  for (const t of TABLES.filter(t => present.includes(t))) {
    // rowid preserva a ordem de criação (row_seq de categories e trades)
    let rows = await src.select<Record<string, unknown>>(`SELECT * FROM ${t} ORDER BY rowid`)
    if (t === 'meta') rows = rows.filter(r => r.key !== 'app' && r.key !== 'schema_version') // controle de migration do SQLite
    if (!rows.length) continue
    const cols = Object.keys(rows[0])
    const conflict = UPSERT[t]
      ? ` ON CONFLICT (owner_id, ${UPSERT[t]}) DO UPDATE SET ${cols.filter(c => c !== UPSERT[t]).map(c => `${c} = excluded.${c}`).join(', ')}`
      : ' ON CONFLICT DO NOTHING' // --force retoma um import parcial sem duplicar
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH)
      const sql = `INSERT INTO public.${t} (${cols.join(', ')}) VALUES ${chunk.map(() => `(${cols.map(() => '?').join(', ')})`).join(', ')}${conflict}`
      out.push(inlineParams(sql, chunk.flatMap(r => cols.map(c => r[c]))))
    }
  }
  return out
}

