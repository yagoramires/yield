import { createClient } from 'npm:@supabase/supabase-js@2'

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  // x-region: o supabase-js manda quando a chamada fixa a região
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-region',
}
export const reply = (status: number, body: string) => new Response(body, { status, headers: { ...CORS, 'content-type': 'application/json' } })
export const fail = (status: number, error: string) => reply(status, JSON.stringify({ error }))
/** Exceção não tratada vira 500 com CORS (senão o navegador só vê erro de rede); a mensagem não vai, pode citar dado interno. */
export const guard = (h: (req: Request) => Promise<Response>) => async (req: Request) => {
  try { return await h(req) } catch { return fail(500, 'erro interno') }
}
export const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '')
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Cliente com o JWT de quem chamou: getUser valida o token e a RPC roda como ele (PostgREST grava as claims dele). */
export const asUser = (jwt: string) => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
  global: { headers: { Authorization: `Bearer ${jwt}` } },
  auth: { persistSession: false, autoRefreshToken: false },
})
