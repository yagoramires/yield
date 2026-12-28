// Integração: a função servida (`npx -y supabase start` e `functions serve`).
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { createClient } from 'npm:@supabase/supabase-js@2'
import postgres from 'npm:postgres@3'

const env = JSON.parse(new TextDecoder().decode(
  (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
)) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string }
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

async function user() {
  const email = `${crypto.randomUUID()}@teste.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  return { id: data.user.id, email, jwt: s.data.session.access_token, c }
}
/** Entra de novo com o código do e-mail, como a tela de apagar a conta. */
async function withCode(u: Awaited<ReturnType<typeof user>>) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: u.email })
  if (error) throw error
  const v = await u.c.auth.verifyOtp({ email: u.email, token: data.properties.email_otp, type: 'email' })
  if (v.error) throw v.error
  return v.data.session!.access_token
}
const del = (jwt: string | null, body: unknown = {}) =>
  fetch(`${env.API_URL}/functions/v1/delete-account`, {
    method: 'POST',
    headers: { ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), apikey: env.ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
const exists = async (id: string) => !(await admin.auth.admin.getUserById(id)).error

Deno.test('sem sessão (só a chave anon) é 401 e ninguém some', async () => {
  const A = await user()
  const r = await del(env.ANON_KEY)
  await r.body?.cancel()
  assertEquals(r.status, 401)
  assert(await exists(A.id))
})

Deno.test('sessão aberta sem o código do e-mail é 403 e a conta fica', async () => {
  const A = await user()
  const r = await del(A.jwt)
  await r.body?.cancel()
  assertEquals(r.status, 403)
  assert(await exists(A.id))
})

Deno.test('apaga só quem chamou, mesmo com o id de outro no corpo, e leva dados e segredos', async () => {
  const [A, B] = [await user(), await user()]
  assertEquals((await A.c.rpc('yield_set_secret', { owner: A.id, kind: 'pluggy', value: 'x' })).error, null)
  assertEquals((await A.c.rpc('yield_has_secret', { owner: A.id, kind: 'pluggy' })).data, true)
  const r = await del(await withCode(A), { id: B.id, user_id: B.id, owner: B.id })
  await r.body?.cancel()
  assertEquals(r.status, 200)
  assert(!(await exists(A.id)))
  assert(await exists(B.id))
  assertEquals((await admin.from('profiles').select('id').eq('id', A.id)).data, [])
  assertEquals((await admin.from('categories').select('id').eq('owner_id', A.id)).data, [])
  assertEquals((await admin.from('profiles').select('id').eq('id', B.id)).data?.length, 1)
  const sql = postgres(env.DB_URL, { prepare: false })
  assertEquals((await sql`select id from vault.secrets where name = ${`pluggy:${A.id}`}`).length, 0)
  await sql.end()
})
