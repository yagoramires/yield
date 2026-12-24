// Unidade: o handler com um fetch de mentira, sem Supabase.
import { assertEquals } from 'jsr:@std/assert@1'
import { quotesHandler } from './handler.ts'

const Y = 'https://query1.finance.yahoo.com/v8/finance/chart/PETR4.SA?range=max&interval=1mo'
const get = (url: string, jwt = 'ok') =>
  new Request(`http://f/quotes?url=${encodeURIComponent(url)}`, { headers: { Authorization: `Bearer ${jwt}` } })

function setup(status = 200) {
  const out: string[] = []
  let t = 0
  const h = quotesHandler({
    signedIn: async jwt => jwt === 'ok',
    fetch: async u => { out.push(String(u)); return new Response(`{"n":${out.length}}`, { status, headers: { 'content-type': 'application/json' } }) },
    now: () => t,
  })
  return { h, out, at: (ms: number) => { t = ms } }
}

Deno.test('duas chamadas iguais em menos de 15 min fazem um único fetch de saída', async () => {
  const { h, out, at } = setup()
  assertEquals(await (await h(get(Y))).json(), { n: 1 })
  at(15 * 60_000 - 1)
  const r = await h(get(Y))
  assertEquals(r.status, 200)
  assertEquals(await r.json(), { n: 1 })
  assertEquals(out, [Y])
  at(15 * 60_000)
  assertEquals(await (await h(get(Y))).json(), { n: 2 })
  assertEquals(out.length, 2)
})

Deno.test('host fora da lista recebe 403 sem fetch de saída', async () => {
  const { h, out } = setup()
  for (const u of ['https://evil.com/x', 'http://query1.finance.yahoo.com/x', 'https://query1.finance.yahoo.com:8443/x', 'https://api.binance.com/api/v3/account', 'nem-url']) {
    const r = await h(get(u))
    assertEquals(r.status, 403, u)
    await r.body?.cancel()
  }
  assertEquals(out, [])
})

Deno.test('sem sessão recebe 401 sem fetch de saída, nem do cache', async () => {
  const { h, out } = setup()
  await (await h(get(Y))).body?.cancel()
  const r = await h(get(Y, 'anon'))
  assertEquals(r.status, 401)
  await r.body?.cancel()
  assertEquals(out.length, 1)
})

Deno.test('resposta de erro passa com o status e não fica no cache', async () => {
  const { h, out } = setup(429)
  for (let i = 0; i < 2; i++) {
    const r = await h(get(Y))
    assertEquals(r.status, 429)
    await r.body?.cancel()
  }
  assertEquals(out.length, 2)
})

Deno.test('Yahoo e Banco Central fora do ar: 502 { error: rede }', async () => {
  const h = quotesHandler({ signedIn: async () => true, fetch: () => Promise.reject(new TypeError('dns')) })
  const r = await h(get('https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados?formato=json'))
  assertEquals(r.status, 502)
  assertEquals(await r.json(), { error: 'rede' })
})

Deno.test('redirecionamento para fora da lista recebe 403 e não fica no cache', async () => {
  const out: string[] = []
  const h = quotesHandler({
    signedIn: async () => true,
    fetch: async u => {
      out.push(String(u))
      const r = new Response('{"x":1}')
      Object.defineProperty(r, 'url', { value: 'https://evil.com/x' })
      return r
    },
  })
  for (let i = 0; i < 2; i++) {
    const r = await h(get(Y))
    assertEquals(r.status, 403)
    assertEquals(await r.json(), { error: 'host fora da lista' })
  }
  assertEquals(out.length, 2)
})

Deno.test('cache guarda no máximo 500 URLs: a mais antiga sai primeiro', async () => {
  const { h, out } = setup()
  const u = (i: number) => `${Y}&i=${i}`
  for (let i = 0; i <= 500; i++) await (await h(get(u(i)))).body?.cancel()
  assertEquals(out.length, 501)
  await (await h(get(u(500)))).body?.cancel()
  await (await h(get(u(1)))).body?.cancel()
  assertEquals(out.length, 501)
  await (await h(get(u(0)))).body?.cancel()
  assertEquals(out.length, 502)
})

Deno.test('erro inesperado vira 500 { error: erro interno } com CORS', async () => {
  const h = quotesHandler({ signedIn: () => Promise.reject(new Error('auth fora')), fetch })
  const r = await h(get(Y))
  assertEquals(r.status, 500)
  assertEquals(r.headers.get('Access-Control-Allow-Origin'), '*')
  assertEquals(await r.json(), { error: 'erro interno' })
})

// --- integração: a função servida (`npx -y supabase start` e `functions serve`), sem sair para o Yahoo ---
Deno.test('servida: sem JWT de usuário 401; com sessão e host fora da lista 403', async () => {
  const env = JSON.parse(new TextDecoder().decode(
    (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
  )) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string }
  const { createClient } = await import('npm:@supabase/supabase-js@2')
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const email = `${crypto.randomUUID()}@teste.local`
  const { error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  const s = await createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  const call = (jwt: string, url: string) =>
    fetch(`${env.API_URL}/functions/v1/quotes?url=${encodeURIComponent(url)}`, { headers: { Authorization: `Bearer ${jwt}`, apikey: env.ANON_KEY } })
  const anon = await call(env.ANON_KEY, Y)
  assertEquals(anon.status, 401)
  await anon.body?.cancel()
  const evil = await call(s.data.session.access_token, 'https://evil.com/x')
  assertEquals(evil.status, 403)
  await evil.body?.cancel()
})
