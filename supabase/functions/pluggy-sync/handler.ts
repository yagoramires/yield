// Sync da Pluggy no servidor: { owner } é o "Sincronizar agora" (quem chamou age pelo dono); { all: true } é o cron diário.
import type postgres from 'npm:postgres@3'
import { BRT_OFFSET_MIN } from '../../../src/domain/calendar.ts'
import { authError, PLUGGY_BASE, PluggyError, type PluggyAuth } from '../../../src/openfinance/pluggy.ts'
import { syncPluggy, type SyncResult } from '../../../src/openfinance/sync.ts'
import { asUser, bearer, CORS, fail, guard, reply, UUID } from '../_shared/http.ts'
import { pgDb } from '../_shared/pgDb.ts'

// o servidor roda em UTC: "hoje" é o dia em Brasília
const today = () => new Date(Date.now() + BRT_OFFSET_MIN * 60_000).toISOString().slice(0, 10)

const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
/** O token é a chave service_role? Aceita a do ambiente da função ou a que o cron lê do Vault
 * (no Supabase hospedado o ambiente pode trazer a chave nova sb_secret_, e o cron manda a JWT legada).
 * Compara os hashes: o tempo da comparação não revela a chave. */
async function isService(sql: postgres.Sql, jwt: string): Promise<boolean> {
  if (!jwt) return false
  const [row] = await sql`select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'`
  const keys = [Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), row?.decrypted_secret].filter((k): k is string => !!k)
  const a = await sha(jwt)
  for (const k of keys) {
    const b = await sha(k)
    if (a.every((x, i) => x === b[i])) return true
  }
  return false
}

export function pluggySyncHandler(sql: postgres.Sql, fetchFn: typeof fetch) {
  /** POST /auth só com as credenciais do próprio dono: item que alguém cadastrou é lido com a chave de quem cadastrou, nunca com a de outro. */
  const pluggyAuth = (owner: string): PluggyAuth => async () => {
    const [row] = await sql`select decrypted_secret from vault.decrypted_secrets where name = public.yield_secret_name(${owner}::uuid, 'pluggy')`
    if (!row) throw new PluggyError('Sem credenciais da Pluggy: configure em Configurações › Contas conectadas.', 'credenciais')
    let creds: { clientId?: unknown; clientSecret?: unknown }
    // a mensagem do JSON.parse cita o texto: não pode ir na resposta
    try { creds = JSON.parse(row.decrypted_secret) } catch { creds = {} }
    if (typeof creds.clientId !== 'string' || typeof creds.clientSecret !== 'string') throw new PluggyError('Credenciais da Pluggy ilegíveis: salve de novo.', 'credenciais')
    return fetchFn(`${PLUGGY_BASE}/auth`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: creds.clientId, clientSecret: creds.clientSecret }), signal: AbortSignal.timeout(30_000),
    })
  }

  /** Uma sync por dono de cada vez: cron e botão juntos intercalam o delete/insert da janela e perdem linhas. null: outra está rodando. */
  async function locked<T>(owner: string, fn: () => Promise<T>): Promise<T | null> {
    const conn = await sql.reserve() // trava de sessão: presa a uma conexão só, não ao pool
    const key = `pluggy-sync:${owner}`
    try {
      const [{ ok }] = await conn`select pg_try_advisory_lock(hashtextextended(${key}, 0)) as ok`
      if (!ok) return null
      try { return await fn() } finally { await conn`select pg_advisory_unlock(hashtextextended(${key}, 0))` }
    } finally { conn.release() }
  }
  const BUSY = 'Já existe uma sincronização em andamento.'

  return guard(async req => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
    if (req.method !== 'POST') return fail(405, 'só POST')

    let body: { owner?: unknown; all?: unknown; refresh?: unknown; test?: unknown }
    try { body = await req.json() } catch { return fail(400, 'corpo inválido') }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail(400, 'corpo inválido')
    const jwt = bearer(req)

    if (body.all === true) {
      if (!(await isService(sql, jwt))) return fail(403, 'só o cron')
      const owners = await sql<{ owner: string }[]>`select substr(name, 8) as owner from vault.secrets where name like 'pluggy:%' order by name`
      // shortcut: um dono por vez numa chamada só; a Edge Function do plano Free para em ~150 s, então com muitos donos
      // (ou bancos lentos) os últimos ficam sem sync naquele dia; upgrade: o cron chamar a função por dono (ou em lotes).
      const out: (SyncResult & { owner: string; skipped?: true })[] = []
      for (const { owner } of owners) {
        if (!UUID.test(owner)) continue
        try {
          const r = await locked(owner, () => syncPluggy(pgDb(sql, owner, null), pluggyAuth(owner), fetchFn, today()))
          // o dono já está sincronizando pelo botão: pula hoje
          out.push(r ? { owner, ...r } : { owner, skipped: true, accounts: 0, inserted: 0, removed: 0, investments: [], errors: [{ itemId: '', label: 'Open Finance', message: BUSY }] })
        } catch (e) {
          // erro de um dono não para os outros
          out.push({ owner, accounts: 0, inserted: 0, removed: 0, investments: [], errors: [{ itemId: '', label: 'Open Finance', message: e instanceof Error ? e.message : String(e) }] })
        }
      }
      return reply(200, JSON.stringify(out))
    }

    const { owner } = body
    if (typeof owner !== 'string' || !UUID.test(owner)) return fail(400, 'corpo inválido')
    const c = asUser(jwt)
    const user = (await c.auth.getUser(jwt)).data.user
    if (!user) return fail(401, 'sessão inválida')
    // como quem chamou: o próprio dono ou um gestor com vínculo ativo
    const access = await c.rpc('yield_can_access', { o: owner })
    if (access.error) throw access.error
    if (access.data !== true) return fail(403, 'sem acesso')

    // "Testar conexão": só o /auth com as credenciais salvas
    if (body.test === true) {
      let res: Response
      try { res = await pluggyAuth(owner)() } catch (e) {
        return fail(400, e instanceof PluggyError ? e.message : 'Sem conexão com a Pluggy')
      }
      if (res.status === 401 || res.status === 403) return fail(400, (await authError(res)).message)
      await res.body?.cancel()
      if (!res.ok) return fail(400, `A Pluggy respondeu com erro (HTTP ${res.status})`)
      return reply(200, JSON.stringify({ ok: true }))
    }

    // shortcut: com refresh a Pluggy pode levar até 90 s relendo os bancos, perto do limite de ~150 s da função no Free; upgrade se estourar.
    // escrita do sistema (uid null), como no cron: sincronizar não é editar, e com o uid do gestor o selo "editado por" marcaria todas as linhas sincronizadas
    const r = await locked(owner, () => syncPluggy(pgDb(sql, owner, null), pluggyAuth(owner), fetchFn, today(), undefined, { refresh: body.refresh === true }))
    return r ? reply(200, JSON.stringify([r])) : fail(409, BUSY)
  })
}
