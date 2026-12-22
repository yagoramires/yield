// Apagar a própria conta (LGPD): só o dono do JWT. Nunca lê id do corpo; o ON DELETE CASCADE leva dados, perfil e vínculos.
import postgres from 'npm:postgres@3'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { asUser, bearer, CORS, fail, guard, reply } from '../_shared/http.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })

Deno.serve(guard(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return fail(405, 'só POST')

  const jwt = bearer(req)
  const { data: { user } } = await asUser(jwt).auth.getUser(jwt)
  if (!user) return fail(401, 'sessão inválida')

  // os segredos do Vault (Pluggy, Binance) não têm FK para a conta: saem antes
  await sql`delete from vault.secrets where name in (${'pluggy:' + user.id}, ${'binance:' + user.id})`
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) return fail(500, 'Não foi possível apagar a conta. Tente de novo.')
  return reply(200, '{}')
}))
