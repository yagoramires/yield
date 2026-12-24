// Unidade: o handler com Binance de mentira. Integração: a função servida (`npx -y supabase start` e `functions serve`).
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { binanceHandler, hmacHex } from './handler.ts'

const M_ID = '00000000-0000-4000-8000-000000000001'
const DOC_Q = 'symbol=LTCBTC&side=BUY&type=LIMIT&timeInForce=GTC&quantity=1&price=0.1&recvWindow=5000&timestamp=1499827319559'
const DOC_SECRET = 'NhqPtmdSJYdKjVHjA7PZj4Mge3R5YNiP1e3UZjInClVN65XAbvqqM6A7H5fATj0j'
const post = (body: unknown, jwt = 'ok') => new Request('http://f/binance', { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: JSON.stringify(body) })

function fake(secret: string | null = JSON.stringify({ apiKey: 'chave-pub', secret: DOC_SECRET })) {
  const out: { url: string; key: string | null }[] = []
  const read: string[] = []
  const h = binanceHandler({
    canAccess: async (jwt, owner) => (jwt === 'ok' ? owner === M_ID : null),
    secret: async owner => { read.push(owner); return secret },
    fetch: async (u, init) => {
      out.push({ url: String(u), key: new Headers(init?.headers).get('X-MBX-APIKEY') })
      return new Response('{"balances":[]}', { status: 200, headers: { 'Retry-After': '7' } })
    },
  })
  return { h, out, read }
}

Deno.test('assina igual à documentação da Binance', async () => {
  assertEquals(await hmacHex(DOC_SECRET, DOC_Q), 'c8db56825ae71d6d79447849e617115f4a920fa2acdcab2b053c4b2838bd6b71')
})

Deno.test('GET assinado com a chave do dono; a resposta volta como { status, body, retryAfter }', async () => {
  const { h, out } = fake()
  const r = await h(post({ owner: M_ID, path: `/api/v3/account?${DOC_Q}` }))
  assertEquals(r.status, 200)
  assertEquals(await r.json(), { status: 200, body: '{"balances":[]}', retryAfter: '7' })
  assertEquals(out, [{ url: `https://api.binance.com/api/v3/account?${DOC_Q}&signature=c8db56825ae71d6d79447849e617115f4a920fa2acdcab2b053c4b2838bd6b71`, key: 'chave-pub' }])
  assert(!out[0].url.includes(DOC_SECRET))
})

Deno.test('só as leituras da lista, com consulta simples: o resto recebe 400 sem ler o segredo', async () => {
  const { h, out, read } = fake()
  const paths = ['/sapi/v1/capital/withdraw/apply?timestamp=1', '/api/v3/order?timestamp=1', '/api/v3/account/../order?timestamp=1',
    '//evil.example/api/v3/account?timestamp=1', 'https://evil.example/api/v3/account', '/api/v3/%61ccount?timestamp=1',
    ...['a=1#x', 'a=1 b', 'a=%2F', 'a=1&signature=x', '@evil.example/'].map(q => `/api/v3/account?${q}`)]
  for (const path of paths) {
    const r = await h(post({ owner: M_ID, path }))
    assertEquals(r.status, 400, path)
    assertEquals((await r.json()).error, 'Chamada não permitida: o yield só lê dados da Binance', path)
  }
  for (const p of ['/api/v3/account', '/sapi/v1/simple-earn/flexible/position', '/sapi/v1/simple-earn/locked/position', '/sapi/v1/fiat/payments', '/sapi/v1/convert/tradeFlow', '/api/v3/myTrades']) {
    const r = await h(post({ owner: M_ID, path: `${p}?timestamp=1&recvWindow=10000` }))
    assertEquals(r.status, 200, p)
    await r.body?.cancel()
  }
  assertEquals(out.length, 6)
  assertEquals(read.length, 6)
})

Deno.test('sem acesso ao dono: 403 sem ler o segredo; JWT inválido: 401', async () => {
  const { h, out, read } = fake()
  const other = await h(post({ owner: '00000000-0000-4000-8000-000000000002', path: '/api/v3/account?timestamp=1' }))
  assertEquals(other.status, 403)
  await other.body?.cancel()
  const anon = await h(post({ owner: M_ID, path: '/api/v3/account?timestamp=1' }, 'anon'))
  assertEquals(anon.status, 401)
  await anon.body?.cancel()
  assertEquals([out.length, read.length], [0, 0])
})

Deno.test('Binance fora do ar: 502 { error: rede }; segredo ilegível não vaza no erro', async () => {
  const down = binanceHandler({ canAccess: async () => true, secret: async () => JSON.stringify({ apiKey: 'k', secret: 's' }), fetch: () => Promise.reject(new TypeError('dns')) })
  const r = await down(post({ owner: M_ID, path: '/api/v3/account?timestamp=1' }))
  assertEquals(r.status, 502)
  assertEquals(await r.json(), { error: 'rede' })
  const bad = await fake('segredo-cru-sem-json').h(post({ owner: M_ID, path: '/api/v3/account?timestamp=1' }))
  assertEquals(bad.status, 500)
  assert(!(await bad.text()).includes('segredo-cru'))
})

Deno.test('erro inesperado (RPC de acesso fora) vira 500 { error: erro interno } com CORS', async () => {
  const h = binanceHandler({ canAccess: () => Promise.reject(new Error('rpc fora')), secret: async () => null, fetch })
  const r = await h(post({ owner: M_ID, path: '/api/v3/account?timestamp=1' }))
  assertEquals(r.status, 500)
  assertEquals(r.headers.get('Access-Control-Allow-Origin'), '*')
  assertEquals(await r.json(), { error: 'erro interno' })
})

// --- integração: JWT de verdade, yield_can_access e o Vault ---
const env = JSON.parse(new TextDecoder().decode(
  (await new Deno.Command('npx', { args: ['-y', 'supabase', 'status', '-o', 'json'], stderr: 'null' }).output()).stdout,
)) as { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string }
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

async function user() {
  const email = `${crypto.randomUUID()}@teste.local`
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'senha-123', email_confirm: true })
  if (error) throw error
  const c = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
  const s = await c.auth.signInWithPassword({ email, password: 'senha-123' })
  if (s.error) throw s.error
  return { id: data.user.id, jwt: s.data.session.access_token, c }
}

const [M, G, X] = [await user(), await user(), await user()]
{
  const { error } = await admin.from('links').insert({ user_id: M.id, gestor_id: G.id, status: 'active' })
  if (error) throw error
  const s = await M.c.rpc('yield_set_secret', { owner: M.id, kind: 'binance', value: JSON.stringify({ apiKey: 'k', secret: 's' }) })
  if (s.error) throw s.error
}

const call = (who: { jwt: string }, owner: string, path: string) =>
  fetch(`${env.API_URL}/functions/v1/binance`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${who.jwt}`, apikey: env.ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ owner, path }),
  })

Deno.test('servida: estranho não usa o segredo de outro dono; o dele não existe', async () => {
  const r = await call(X, M.id, '/api/v3/account?timestamp=1')
  assertEquals(r.status, 403)
  await r.body?.cancel()
  const own = await call(X, X.id, '/api/v3/account?timestamp=1')
  assertEquals(own.status, 400)
  assertEquals((await own.json()).error, 'Sem chave da Binance: configure em Configurações › Contas conectadas.')
})

Deno.test('servida: gestor passa pelo acesso do dono; caminho fora da lista recebe 400 antes da Binance', async () => {
  for (const who of [G, M]) {
    const r = await call(who, M.id, '/api/v3/order?timestamp=1')
    assertEquals(r.status, 400)
    assertEquals((await r.json()).error, 'Chamada não permitida: o yield só lê dados da Binance')
  }
})

Deno.test('servida: sem JWT de usuário recebe 401', async () => {
  const r = await call({ jwt: env.ANON_KEY }, M.id, '/api/v3/account?timestamp=1')
  assertEquals(r.status, 401)
  await r.body?.cancel()
})
