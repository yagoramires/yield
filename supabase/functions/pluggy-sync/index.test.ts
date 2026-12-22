// Roda contra o Supabase local: `npx -y supabase start` e `npx -y supabase functions serve`.
// O handler roda aqui com Pluggy de mentira e o resto de verdade (JWT, yield_can_access, Vault, pgDb); a função servida, só os acessos.
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { createClient } from 'npm:@supabase/supabase-js@2'
import postgres from 'npm:postgres@3'
import { savePluggyItem } from '../../../src/db/gastosRepo.ts'
import { pgDb } from '../_shared/pgDb.ts'
import { pluggySyncHandler } from './handler.ts'

const env = JSON.parse(new TextDecoder().decode(
  (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
)) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string }
Deno.env.set('SUPABASE_URL', env.API_URL)
Deno.env.set('SUPABASE_ANON_KEY', env.ANON_KEY)
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', env.SERVICE_ROLE_KEY)
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const sql = postgres(env.DB_URL, { prepare: false, max: 2 })

async function user() {
  const email = `${crypto.randomUUID()}@teste.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  return { id: data.user.id, jwt: s.data.session.access_token, c }
}

const ITEM = crypto.randomUUID(), ACC = crypto.randomUUID(), TXN = crypto.randomUUID()
const [M, X] = [await user(), await user()]
{
  const s = await M.c.rpc('yield_set_secret', { owner: M.id, kind: 'pluggy', value: JSON.stringify({ clientId: `cid-${M.id}`, clientSecret: 'cs' }) })
  if (s.error) throw s.error
  await savePluggyItem(pgDb(sql, M.id, M.id), ITEM, 'Banco Teste')
}

// Pluggy de mentira: uma conta e uma transação; guarda quem autenticou
function fakePluggy() {
  const calls: string[] = []
  const authed: string[] = []
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input))
    calls.push(`${init?.method ?? 'GET'} ${u.pathname}`)
    if (u.pathname === '/auth') { authed.push(JSON.parse(String(init?.body)).clientId); return json({ apiKey: 'K' }) }
    if (u.pathname.startsWith('/items/')) return json({ id: ITEM, status: 'UPDATED', lastUpdatedAt: '2026-12-20T10:00:00Z' })
    if (u.pathname === '/accounts') return json({ results: [{ id: ACC, type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', itemId: ITEM, balance: 10 }] })
    if (u.pathname === '/v2/transactions') return json({ results: [{ id: TXN, date: '2026-12-20T15:00:00.000Z', description: 'Padaria', amount: -12.5, type: 'DEBIT', status: 'POSTED' }], next: null })
    if (u.pathname === '/investments') return json({ results: [], totalPages: 0 })
    return new Response('{}', { status: 404 })
  }) as typeof fetch
  return { fn, calls, authed }
}

const post = (body: unknown, jwt: string) => new Request('http://f/pluggy-sync', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify(body) })

Deno.test('{ owner }: grava a transação da Pluggy com o owner_id do dono, autenticando com a credencial dele', async () => {
  const p = fakePluggy()
  const r = await pluggySyncHandler(sql, p.fn)(post({ owner: M.id }, M.jwt))
  assertEquals(r.status, 200)
  const [res] = await r.json()
  assertEquals([res.accounts, res.inserted, res.errors], [1, 1, []])
  assertEquals(p.authed, [`cid-${M.id}`])
  const { data, error } = await admin.from('transactions').select('owner_id, description, amount_cents, date').eq('owner_id', M.id)
  if (error) throw error
  assertEquals(data, [{ owner_id: M.id, description: 'Padaria', amount_cents: -1250, date: '2026-12-20' }])
})

Deno.test('JWT de outro usuário: 403 sem falar com a Pluggy; sem JWT de usuário: 401', async () => {
  const p = fakePluggy()
  const h = pluggySyncHandler(sql, p.fn)
  const other = await h(post({ owner: M.id }, X.jwt))
  assertEquals(other.status, 403)
  await other.body?.cancel()
  const anon = await h(post({ owner: M.id }, env.ANON_KEY))
  assertEquals(anon.status, 401)
  await anon.body?.cancel()
  assertEquals(p.calls, [])
})

Deno.test('{ all }: só com a chave service_role; sincroniza cada dono com o segredo da Pluggy', async () => {
  const p = fakePluggy()
  const h = pluggySyncHandler(sql, p.fn)
  for (const jwt of [M.jwt, env.ANON_KEY, '']) {
    const r = await h(post({ all: true }, jwt))
    assertEquals(r.status, 403)
    await r.body?.cancel()
  }
  assertEquals(p.calls, [])
  const r = await h(post({ all: true }, env.SERVICE_ROLE_KEY))
  assertEquals(r.status, 200)
  const out = await r.json() as { owner: string; accounts: number; errors: unknown[] }[]
  const mine = out.find(o => o.owner === M.id)
  assertEquals([mine?.accounts, mine?.errors], [1, []])
  assert(!out.some(o => o.owner === X.id)) // X não tem segredo da Pluggy
})

Deno.test('{ owner, test }: só o /auth; credencial recusada vira 400 com a mensagem', async () => {
  const p = fakePluggy()
  const ok = await pluggySyncHandler(sql, p.fn)(post({ owner: M.id, test: true }, M.jwt))
  assertEquals([ok.status, await ok.json()], [200, { ok: true }])
  assertEquals(p.calls, ['POST /auth'])
  const denied = await pluggySyncHandler(sql, (async () => new Response('{}', { status: 401 })) as typeof fetch)(post({ owner: M.id, test: true }, M.jwt))
  assertEquals([denied.status, await denied.json()], [400, { error: 'Client ID ou Client Secret inválidos' }])
  const none = await pluggySyncHandler(sql, p.fn)(post({ owner: X.id, test: true }, X.jwt))
  assertEquals([none.status, (await none.json()).error], [400, 'Sem credenciais da Pluggy: configure em Configurações › Contas conectadas.'])
})

// --- a função servida ---
const call = (jwt: string, body: unknown) =>
  fetch(`${env.API_URL}/functions/v1/pluggy-sync`, {
    method: 'POST', headers: { Authorization: `Bearer ${jwt}`, apikey: env.ANON_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body),
  })

Deno.test('servida: estranho recebe 403; { all } sem service_role recebe 403', async () => {
  for (const [jwt, body] of [[X.jwt, { owner: M.id }], [M.jwt, { all: true }], [env.ANON_KEY, { all: true }]] as const) {
    const r = await call(jwt, body)
    assertEquals(r.status, 403, JSON.stringify(body))
    await r.body?.cancel()
  }
})

Deno.test('servida: dono sem bancos roda a sync (carrega sync.ts no edge-runtime) e devolve [SyncResult]', async () => {
  const r = await call(X.jwt, { owner: X.id })
  assertEquals(r.status, 200)
  assertEquals(await r.json(), [{ accounts: 0, inserted: 0, removed: 0, errors: [], investments: [], items: [] }])
})

Deno.test({ name: 'fecha o pool', sanitizeResources: false, fn: () => sql.end() })
