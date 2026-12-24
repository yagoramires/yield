import type { Db } from '../db/db.ts'

// Toda tabela de dados do schema (as com owner_id); o teste compara com o information_schema.
export const DATA_TABLES = [
  'meta', 'notes', 'trades', 'corporate_events', 'dividends', 'darf_payments', 'quotes', 'manual_assets', 'ticker_aliases',
  'accounts', 'transactions', 'categories', 'category_rules', 'category_overrides', 'subscription_dismissals', 'pluggy_items',
  'budget_months', 'income_sources', 'budget_lines', 'budget_dismissals', 'issuers', 'brokers', 'rf_moves', 'rf_positions',
  'crypto_balances', 'budget_goals', 'pluggy_investments', 'possessions', 'quote_dividends', 'asset_segments',
  'budget_overrides', 'savings_goals',
] as const

/** Todas as linhas do dono de `db`, uma chave por tabela (o RLS limita ao dono). Segredos ficam no Vault, fora daqui. */
export async function exportAll(db: Db): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {}
  for (const t of DATA_TABLES) out[t] = await db.select(`select * from ${t}`)
  return out
}
