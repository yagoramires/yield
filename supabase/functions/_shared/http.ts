import { createClient } from 'npm:@supabase/supabase-js@2'

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
export const reply = (status: number, body: string) => new Response(body, { status, headers: { ...CORS, 'content-type': 'application/json' } })
export const fail = (status: number, error: string) => reply(status, JSON.stringify({ error }))
export const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '')
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Cliente com o JWT de quem chamou: getUser valida o token e a RPC roda como ele (PostgREST grava as claims dele). */
export const asUser = (jwt: string) => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
  global: { headers: { Authorization: `Bearer ${jwt}` } },
  auth: { persistSession: false, autoRefreshToken: false },
})
