// Roda no servidor as funções dos repos que recebem `Db`. O navegador manda só o nome da função e os argumentos; nunca SQL.
import postgres from 'npm:postgres@3'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { decode, encode } from '../../../src/cloud/codec.ts'
import * as repo from '../../../src/db/repo.ts'
import * as gastosRepo from '../../../src/db/gastosRepo.ts'
import * as orcamentoRepo from '../../../src/db/orcamentoRepo.ts'
import * as rendaFixaRepo from '../../../src/db/rendaFixaRepo.ts'
import * as irRepo from '../../../src/db/irRepo.ts'
import * as bensRepo from '../../../src/db/bensRepo.ts'
import * as b3 from '../../../src/import/b3.ts'
import { repairCryptoSymbols } from '../../../src/quotes/yahoo.ts'
import * as ops from '../../../src/server/ops.ts'
import { pgDb } from '../_shared/pgDb.ts'

// Allowlist fechada. O refreshQuotes do yahoo precisa do fetch: vai pelo ops. Pluggy e Binance ficam nas Tasks 7 e 8.
export const MODULES = { repo, gastosRepo, orcamentoRepo, rendaFixaRepo, irRepo, bensRepo, b3, yahoo: { repairCryptoSymbols }, ops }

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: string) => new Response(body, { status, headers: { ...CORS, 'content-type': 'application/json' } })
const fail = (status: number, error: string) => reply(status, JSON.stringify({ error }))

// Só propriedade própria e função: `constructor`, `__proto__` e `toString` não passam.
function lookup(fn: string): ((...a: unknown[]) => unknown) | null {
  const [mod, name, ...rest] = fn.split('.')
  if (rest.length || !Object.hasOwn(MODULES, mod)) return null
  const m = MODULES[mod as keyof typeof MODULES] as Record<string, unknown>
  const f = Object.hasOwn(m, name) ? m[name] : null
  return typeof f === 'function' ? f as (...a: unknown[]) => unknown : null
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return fail(405, 'só POST')

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '')
  // Cliente com o JWT de quem chamou: getUser valida o token e a RPC roda como ele (PostgREST grava as claims dele).
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: { user } } = await asUser.auth.getUser(jwt)
  if (!user) return fail(401, 'sessão inválida')

  let body: { owner?: unknown; fn?: unknown; args?: unknown }
  try { body = await req.json() } catch { return fail(400, 'corpo inválido') }
  const { owner, fn, args } = body
  if (typeof owner !== 'string' || !UUID.test(owner) || typeof fn !== 'string' || typeof args !== 'string') return fail(400, 'corpo inválido')

  const access = await asUser.rpc('yield_can_access', { o: owner })
  if (access.error) return fail(500, access.error.message)
  if (access.data !== true) return fail(403, 'sem acesso')

  const f = lookup(fn)
  if (!f) return fail(404, `função desconhecida: ${fn}`)

  try {
    const a = decode<unknown[]>(args)
    if (!Array.isArray(a)) return fail(400, 'args não é lista')
    return reply(200, encode(await f(pgDb(sql, owner, user.id), ...a)))
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : String(e))
  }
})
