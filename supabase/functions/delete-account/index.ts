// Apagar a própria conta (LGPD): só o dono do JWT. Nunca lê id do corpo; tudo ou nada.
import postgres from 'npm:postgres@3'
import { asUser, bearer, CORS, fail, guard, reply } from '../_shared/http.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })

Deno.serve(guard(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return fail(405, 'só POST')

  const jwt = bearer(req)
  const { data: { user } } = await asUser(jwt).auth.getUser(jwt)
  if (!user) return fail(401, 'sessão inválida')

  // numa transação só: os segredos do Vault (sem FK para a conta) e a conta, que leva o resto por ON DELETE CASCADE
  await sql.begin(async tx => {
    await tx`delete from vault.secrets where name in (${'pluggy:' + user.id}, ${'binance:' + user.id})`
    await tx`delete from auth.users where id = ${user.id}`
  })
  return reply(200, '{}')
}))
