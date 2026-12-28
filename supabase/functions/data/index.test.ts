// Roda contra o Supabase local: `npx -y supabase start` e `npx -y supabase functions serve`.
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { createClient } from 'npm:@supabase/supabase-js@2'
import postgres from 'npm:postgres@3'
import { decode, encode } from '../../../src/cloud/codec.ts'
import { pgDb } from '../_shared/pgDb.ts'

const env = JSON.parse(new TextDecoder().decode(
  (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
)) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string }
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

async function user(): Promise<{ id: string; jwt: string }> {
  const email = `${crypto.randomUUID()}@teste.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  return { id: data.user.id, jwt: s.data.session.access_token }
}

const [M, G, X] = [await user(), await user(), await user()]
{
  const { error } = await admin.from('links').insert({ user_id: M.id, gestor_id: G.id, status: 'active' })
  if (error) throw error
}

const call = (who: { jwt: string }, owner: string, fn: string, args: unknown[] = [], extra: Record<string, unknown> = {}) =>
  fetch(`${env.API_URL}/functions/v1/data`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${who.jwt}`, apikey: env.ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ owner, fn, args: encode(args), ...extra }),
  })

Deno.test('M lê os próprios gastos com as categorias semeadas', async () => {
  const r = await call(M, M.id, 'gastosRepo.loadGastos')
  assertEquals(r.status, 200)
  const g = decode<{ categories: { name: string; builtin: number }[] }>(await r.text())
  assertEquals(g.categories.filter(c => c.builtin).length, 17)
})

Deno.test('estranho sem vínculo recebe 403', async () => {
  const r = await call(X, M.id, 'gastosRepo.loadGastos')
  assertEquals(r.status, 403)
  await r.body?.cancel()
})

Deno.test('fn fora da allowlist recebe 404', async () => {
  for (const fn of ['gastosRepo.constructor', 'gastosRepo.__proto__', 'x.y', 'gastosRepo', 'toString.call']) {
    const r = await call(M, M.id, fn)
    assertEquals(r.status, 404, fn)
    await r.body?.cancel()
  }
})

Deno.test('sem JWT válido recebe 401', async () => {
  const r = await call({ jwt: env.ANON_KEY }, M.id, 'gastosRepo.loadGastos')
  assertEquals(r.status, 401)
  await r.body?.cancel()
})

Deno.test('gestor grava no dono: owner_id = M e updated_by = G', async () => {
  const r = await call(G, M.id, 'gastosRepo.saveCategory', ['Pets', true])
  assertEquals(r.status, 200)
  const id = decode<string>(await r.text())
  const { data, error } = await admin.from('categories').select('owner_id, updated_by').eq('id', id).single()
  if (error) throw error
  assertEquals(data, { owner_id: M.id, updated_by: G.id })
})

Deno.test('system: true numa edição comum não esconde o gestor', async () => {
  const r = await call(G, M.id, 'gastosRepo.saveCategory', ['Aquário', true], { system: true })
  assertEquals(r.status, 200)
  const id = decode<string>(await r.text())
  const { data, error } = await admin.from('categories').select('owner_id, updated_by').eq('id', id).single()
  if (error) throw error
  assertEquals(data, { owner_id: M.id, updated_by: G.id })
})

Deno.test('system: true na linha automática do orçamento grava sem "editado por"; na manual, com', async () => {
  const line = { month: '2026-12', kind: 'saida', name: 'Streaming', amountCents: 1000, recurring: true, categoryId: null, installmentCurrent: null, installmentTotal: null, sourceId: null, position: 0, grupo: 'fixo' }
  for (const [sourceKey, by] of [['sub:streaming@2026-12', null], [null, G.id]]) {
    const r = await call(G, M.id, 'orcamentoRepo.saveLine', [{ ...line, sourceKey }], { system: true })
    assertEquals(r.status, 200)
    const { data, error } = await admin.from('budget_lines').select('updated_by').eq('id', decode<string>(await r.text())).single()
    if (error) throw error
    assertEquals(data, { updated_by: by })
  }
})

Deno.test('estranho com system: true continua 403', async () => {
  const r = await call(X, M.id, 'gastosRepo.saveCategory', ['Invasão', true], { system: true })
  assertEquals(r.status, 403)
  await r.body?.cancel()
  const { data } = await admin.from('categories').select('id').eq('owner_id', M.id).eq('name', 'Invasão')
  assertEquals(data, [])
})

Deno.test('erro do repo vira 500 com texto genérico, sem a mensagem do Postgres', async () => {
  // objeto como parâmetro: o inlineParams recusa
  const e = await call(M, M.id, 'gastosRepo.saveCategory', [{ objeto: 1 }, true])
  assertEquals(e.status, 500)
  assertEquals((await e.json()).error, 'Não foi possível concluir. Tente de novo.')
})

Deno.test('pgDb com uid vazio não vira acesso de serviço', async () => {
  const sql = postgres(env.DB_URL, { prepare: false, max: 1 })
  try {
    let failed = false
    await pgDb(sql, M.id, '').select('SELECT id FROM categories').catch(() => { failed = true })
    assert(failed)
    assert((await pgDb(sql, M.id, null).select('SELECT id FROM categories')).length > 0)
  } finally { await sql.end() }
})
