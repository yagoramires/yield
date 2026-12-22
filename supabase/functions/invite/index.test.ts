// Integração: a função servida (`npx -y supabase start` e `functions serve`), com o e-mail de verdade no Mailpit.
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { createClient } from 'npm:@supabase/supabase-js@2'

const env = JSON.parse(new TextDecoder().decode(
  (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
)) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; MAILPIT_URL: string }
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const TAKEN = 'Essa pessoa já é acompanhada por alguém'
const newEmail = () => `${crypto.randomUUID()}@teste.local`

async function user(gestor = false) {
  const email = newEmail()
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  if (gestor) {
    const g = await admin.from('profiles').update({ is_gestor: true }).eq('id', data.user.id)
    if (g.error) throw g.error
  }
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  return { id: data.user.id, email, jwt: s.data.session.access_token, c }
}

const invite = (who: { jwt: string }, body: unknown) =>
  fetch(`${env.API_URL}/functions/v1/invite`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${who.jwt}`, apikey: env.ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

const userId = async (email: string) => (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.find(u => u.email === email)?.id
const linkOf = async (id: string) => (await admin.from('links').select('gestor_id, status').eq('user_id', id).maybeSingle()).data

/** Último e-mail para `to` no Mailpit (o Auth manda em segundo plano: espera chegar). */
async function mail(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`)).json()
    if (list.messages?.length) return (await (await fetch(`${env.MAILPIT_URL}/api/v1/message/${list.messages[0].ID}`)).json()).Text
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error(`sem e-mail "${subject}" para ${to}`)
}

const [G, G2, X] = [await user(true), await user(true), await user()]

Deno.test('quem não é gestor recebe 403 e ninguém é convidado', async () => {
  const email = newEmail()
  const r = await invite(X, { email, name: 'Alguém' })
  assertEquals(r.status, 403)
  await r.body?.cancel()
  assertEquals(await userId(email), undefined)
})

Deno.test('sem JWT de usuário: 401; corpo sem nome ou e-mail: 400', async () => {
  const anon = await invite({ jwt: env.ANON_KEY }, { email: newEmail(), name: 'A' })
  assertEquals(anon.status, 401)
  await anon.body?.cancel()
  for (const body of [{ email: newEmail() }, { email: 'sem-arroba', name: 'A' }, { email: newEmail(), name: '  ' }]) {
    const r = await invite(G, body)
    assertEquals(r.status, 400, JSON.stringify(body))
    await r.body?.cancel()
  }
})

Deno.test('gestor convida e-mail novo: conta criada com o nome, vínculo pendente e e-mail do convite', async () => {
  const email = newEmail()
  const r = await invite(G, { email: email.toUpperCase(), name: 'Mãe' })
  assertEquals(r.status, 200)
  const id = (await r.json()).user_id
  assertEquals(id, await userId(email))
  assertEquals(await linkOf(id), { gestor_id: G.id, status: 'pending' })
  assertEquals((await admin.from('profiles').select('name').eq('id', id).single()).data, { name: 'Mãe' })
  assert((await mail(email, 'Convite para o Yield')).includes('Olá, Mãe.'))
})

Deno.test('pessoa já acompanhada: 409 com o texto, e o vínculo de antes fica', async () => {
  const email = newEmail()
  assertEquals((await invite(G, { email, name: 'M' })).status, 200)
  const r = await invite(G2, { email, name: 'M' })
  assertEquals(r.status, 409)
  assertEquals((await r.json()).error, TAKEN)
  assertEquals(await linkOf((await userId(email))!), { gestor_id: G.id, status: 'pending' })
})

Deno.test('quem já tem conta ganha só o vínculo; o gestor não convida a si mesmo', async () => {
  const P = await user()
  const r = await invite(G, { email: P.email, name: 'Outro nome' })
  assertEquals(r.status, 200)
  await r.body?.cancel()
  assertEquals(await linkOf(P.id), { gestor_id: G.id, status: 'pending' })
  const self = await invite(G, { email: G.email, name: 'Eu' })
  assertEquals(self.status, 400)
  await self.body?.cancel()
  assertEquals(await linkOf(G.id), null)
})

Deno.test('fluxo: convite, código do e-mail, aceite e desvínculo tiram o acesso do gestor', async () => {
  const email = newEmail()
  const r = await invite(G, { email, name: 'Mãe' })
  assertEquals(r.status, 200)
  const id = (await r.json()).user_id
  await mail(email, 'Convite para o Yield')

  // a convidada entra pelo código, como no Login do app
  const M = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const sent = await M.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  assertEquals(sent.error, null)
  const code = (await mail(email, 'Seu código do Yield')).match(/\b\d{6}\b/)![0]
  const v = await M.auth.verifyOtp({ email, token: code, type: 'email' })
  assertEquals(v.error, null)

  const canAccess = async () => (await G.c.rpc('yield_can_access', { o: id })).data
  assertEquals((await G.c.from('links').select('user_id, status').eq('user_id', id)).data, [{ user_id: id, status: 'pending' }])
  assertEquals(await canAccess(), false)

  assertEquals((await M.from('profiles').select('name').eq('id', G.id)).data?.length, 1)
  assertEquals((await M.from('links').update({ status: 'active' }).eq('user_id', id)).error, null)
  assertEquals((await G.c.from('links').select('status').eq('user_id', id)).data, [{ status: 'active' }])
  assertEquals(await canAccess(), true)

  assertEquals((await M.from('links').delete().eq('user_id', id)).error, null)
  assertEquals((await G.c.from('links').select('status').eq('user_id', id)).data, [])
  assertEquals(await canAccess(), false)
})
