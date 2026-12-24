import type { Db } from './db.ts'

/** Config em JSON na tabela meta: linha ausente, JSON inválido ou formato que o `valida` rejeita caem no padrão. */
export function lerJson<T>(rows: { value: string }[], padrao: T, valida: (v: any) => T): T {
  try { return rows.length ? valida(JSON.parse(rows[0].value)) : padrao } catch { return padrao }
}

export async function saveJson(db: Db, key: string, value: unknown): Promise<void> {
  await db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)])
}
