import type { Db } from './db.ts'

/** Config em JSON na tabela meta: linha ausente, JSON inválido ou formato que o `valida` rejeita caem no padrão. Sem `valida`, vale o que for lista ou objeto como o padrão. */
export function lerJson<T>(rows: { value: string }[], padrao: T, valida: (v: any) => T = v => (v && typeof v === 'object' && Array.isArray(v) === Array.isArray(padrao) ? v : padrao)): T {
  try { return rows.length ? valida(JSON.parse(rows[0].value)) : padrao } catch { return padrao }
}

export const lerMeta = async <T>(db: Db, key: string, padrao: T, valida?: (v: any) => T): Promise<T> =>
  lerJson(await db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]), padrao, valida)

export async function saveJson(db: Db, key: string, value: unknown): Promise<void> {
  await db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)])
}
