// Sem imports: a Edge Function carrega este arquivo, e o client.ts puxa o Tauri.
export interface Db {
  select<T>(sql: string, params?: unknown[]): Promise<T[]>
  execute(sql: string, params?: unknown[]): Promise<{ rowsAffected: number }>
  close(): Promise<void>
}
