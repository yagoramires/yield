import postgres from 'npm:postgres@3'
import { asUser } from '../_shared/http.ts'
import { binanceHandler } from './handler.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })

Deno.serve(binanceHandler({
  canAccess: async (jwt, owner) => {
    const c = asUser(jwt)
    if (!(await c.auth.getUser(jwt)).data.user) return null
    // como quem chamou: o próprio dono ou um gestor com vínculo ativo
    const r = await c.rpc('yield_can_access', { o: owner })
    if (r.error) throw r.error
    return r.data === true
  },
  secret: async owner => {
    const [row] = await sql`select decrypted_secret from vault.decrypted_secrets where name = public.yield_secret_name(${owner}::uuid, 'binance')`
    return row?.decrypted_secret ?? null
  },
  fetch,
}))
