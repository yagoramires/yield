// Sem imports: a Edge Function carrega este arquivo, e o client.ts puxa o Tauri.
export interface Db {
  select<T>(sql: string, params?: unknown[]): Promise<T[]>
  execute(sql: string, params?: unknown[]): Promise<{ rowsAffected: number }>
  close(): Promise<void>
}

/** Os `(?, ?), (?, ?)` de um INSERT de várias linhas. */
export const placeholders = (rows: unknown[][]): string => rows.map(r => `(${r.map(() => '?').join(', ')})`).join(', ')

export type Stmt = [sql: string, params: unknown[]]
/** Vários comandos numa transação só (o yield_execute aceita): ou todos valem, ou nenhum. */
export async function executeAll(db: Db, stmts: Stmt[]): Promise<void> {
  if (stmts.length) await db.execute(stmts.map(s => s[0]).join(';\n'), stmts.flatMap(s => s[1]))
}
