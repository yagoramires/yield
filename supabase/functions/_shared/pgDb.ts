import type postgres from 'npm:postgres@3'
import type { Db } from '../../../src/db/db.ts'
import { inlineParams } from '../../../src/db/inline.ts'

// Db do servidor: cada comando numa transação, com as claims locais a ela (set_config de sessão vazaria pelo pool).
// role service_role + sub: as RPCs checam o acesso do sub ao owner. só uid null (cron) é acesso de serviço, sem sub: um uid vazio por engano não abre tudo.
export function pgDb(sql: postgres.Sql, owner: string, uid: string | null): Db {
  const claims = JSON.stringify(uid !== null ? { role: 'service_role', sub: uid } : { role: 'service_role' })
  const rpc = (fn: 'select' | 'execute', q: string, params?: unknown[]) => sql.begin(async tx => {
    await tx`select set_config('request.jwt.claims', ${claims}, true)`
    const text = inlineParams(q, params)
    const [{ r }] = fn === 'select'
      ? await tx`select public.yield_select(${owner}, ${text}) as r`
      : await tx`select public.yield_execute(${owner}, ${text}) as r`
    return r
  })
  return {
    select: async <T>(q: string, params?: unknown[]) => await rpc('select', q, params) as T[],
    execute: async (q, params) => ({ rowsAffected: await rpc('execute', q, params) as number }),
    close: async () => {}, // o pool é da função, não do Db
  }
}
