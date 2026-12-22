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
const sql = postgres(env.DB_URL, { prepare: false, max: 4 })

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

Deno.test('duas syncs do mesmo dono ao mesmo tempo: uma roda, a outra recebe 409', async () => {
  const p = fakePluggy()
  // Pluggy lenta: a primeira ainda está com a trava quando a segunda chega
  const slow = (async (input: RequestInfo | URL, init?: RequestInit) => { await new Promise(r => setTimeout(r, 300)); return p.fn(input, init) }) as typeof fetch
  const h = pluggySyncHandler(sql, slow)
  const rs = await Promise.all([h(post({ owner: M.id }, M.jwt)), h(post({ owner: M.id }, M.jwt))])
  const busy = rs.find(r => r.status === 409)
  assertEquals(rs.map(r => r.status).sort(), [200, 409])
  assertEquals(await busy!.json(), { error: 'Já existe uma sincronização em andamento.' })
  await rs.find(r => r.status === 200)!.body?.cancel()
  // a trava saiu: a próxima roda
  const again = await h(post({ owner: M.id }, M.jwt))
  assertEquals(again.status, 200)
  await again.body?.cancel()
})

Deno.test('{ all } pula o dono que já está sincronizando e segue com os outros', async () => {
  const held = await sql.reserve()
  try {
    await held`select pg_advisory_lock(hashtextextended(${`pluggy-sync:${M.id}`}, 0))`
    const r = await pluggySyncHandler(sql, fakePluggy().fn)(post({ all: true }, env.SERVICE_ROLE_KEY))
    assertEquals(r.status, 200)
    const mine = (await r.json() as { owner: string; skipped?: true; errors: { message: string }[] }[]).find(o => o.owner === M.id)
    assertEquals([mine?.skipped, mine?.errors[0].message], [true, 'Já existe uma sincronização em andamento.'])
  } finally {
    await held`select pg_advisory_unlock(hashtextextended(${`pluggy-sync:${M.id}`}, 0))`
    held.release()
  }
})

Deno.test('corpo JSON que não é objeto: 400', async () => {
  const h = pluggySyncHandler(sql, fakePluggy().fn)
  for (const b of ['null', '[]', '1', '"x"']) {
    const r = await h(new Request('http://f/pluggy-sync', { method: 'POST', headers: { Authorization: `Bearer ${M.jwt}` }, body: b }))
    assertEquals(r.status, 400, b)
    await r.body?.cancel()
  }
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

Deno.test('gestor com vínculo ativo sincroniza: as linhas sincronizadas ficam com updated_by nulo (sync não é edição)', async () => {
  const G = await user()
  const l = await admin.from('links').insert({ user_id: M.id, gestor_id: G.id, status: 'active' })
  if (l.error) throw l.error
  const r = await pluggySyncHandler(sql, fakePluggy().fn)(post({ owner: M.id }, G.jwt))
  assertEquals(r.status, 200)
  await r.body?.cancel()
  const { data, error } = await admin.from('transactions').select('updated_by').eq('owner_id', M.id)
  if (error) throw error
  assert(data.length > 0)
  assertEquals(data.map(t => t.updated_by), data.map(() => null))
})

Deno.test({ name: 'fecha o pool', sanitizeResources: false, fn: () => sql.end() })
