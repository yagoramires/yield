// Só o shell estático (index.html + assets do build). Nada de dados: o que não é GET same-origin estático passa direto para a rede.
const CACHE = 'yield-shell-v3' // subir ao mudar a lógica do shell: o activate apaga os caches de outro nome
const STATIC = /^\/(assets\/|icon\.png$|manifest\.webmanifest$|theme-boot\.js$)/

// index.html novo (outro deploy): guarda e apaga os assets com hash que ele não cita mais. Chunk carregado sob demanda
// some do cache junto, mas volta no próximo fetch: só o deploy faz churn, não cada abertura.
async function saveShell(res) {
  const k = await caches.open(CACHE)
  const html = await res.clone().text()
  const old = await k.match('/').then(o => o?.text())
  await k.put('/', res)
  if (old === undefined || old === html) return
  const used = new Set(html.match(/\/assets\/[^"'\s)]+/g) ?? [])
  for (const req of await k.keys()) {
    const p = new URL(req.url).pathname
    if (p.startsWith('/assets/') && !used.has(p)) await k.delete(req)
  }
}

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.add('/')).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const r = e.request
  const u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin) return // Supabase, functions e afins: nunca passam por aqui
  if (r.mode === 'navigate') { // rede primeiro; offline cai no index.html guardado
    e.respondWith(fetch(r).then(res => { if (res.ok) e.waitUntil(saveShell(res.clone())); return res }).catch(() => caches.match('/')))
    return
  }
  if (STATIC.test(u.pathname)) {
    // o fallback do SPA responde HTML a asset que não existe: só guarda se o tipo bate com o arquivo
    const okType = (t) => !/text\/html/.test(t) && (u.pathname.startsWith('/assets/') ? /javascript|css|image|font|wasm/.test(t) : true)
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok && okType(res.headers.get('content-type') ?? '')) { const c = res.clone(); caches.open(CACHE).then(k => k.put(r, c)) } return res })))
  }
})
