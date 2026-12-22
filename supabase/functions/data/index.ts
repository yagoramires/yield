// Roda no servidor as funções dos repos que recebem `Db`. O navegador manda só o nome da função e os argumentos; nunca SQL.
import postgres from 'npm:postgres@3'
import { decode, encode } from '../../../src/cloud/codec.ts'
import { MODULES } from '../../../src/server/modules.ts'
import { asUser as userClient, bearer, CORS, fail, reply, UUID } from '../_shared/http.ts'
import { pgDb } from '../_shared/pgDb.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })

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

  const jwt = bearer(req)
  const asUser = userClient(jwt)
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
