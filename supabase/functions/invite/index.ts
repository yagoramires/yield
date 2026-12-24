// Convite do gestor: cria a conta da pessoa (ou acha a que já existe) e o vínculo pendente. Só ela aceita (RLS de links).
import postgres from 'npm:postgres@3'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { asUser, bearer, CORS, fail, guard, reply } from '../_shared/http.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
const TAKEN = 'Essa pessoa já é acompanhada por alguém'

Deno.serve(guard(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return fail(405, 'só POST')

  const jwt = bearer(req)
  const { data: { user } } = await asUser(jwt).auth.getUser(jwt)
  if (!user) return fail(401, 'sessão inválida')
  const [me] = await sql`select is_gestor from public.profiles where id = ${user.id}`
  if (!me?.is_gestor) return fail(403, 'Só a conta de gestor convida')

  let body: { email?: unknown; name?: unknown }
  try { body = await req.json() } catch { return fail(400, 'corpo inválido') }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !name) return fail(400, 'Informe o nome e o e-mail')

  // quem já tem conta não passa pelo convite do Auth (ele recusa e-mail existente): ganha só o vínculo, que aparece no app
  const [found] = await sql`select id, email_confirmed_at from auth.users where email = ${email}`
  let id: string = found?.id
  if (id === user.id) return fail(400, 'Você não pode se convidar')
  if (!id) {
    const inv = await admin.auth.admin.inviteUserByEmail(email, { data: { name } })
    if (inv.error) return fail(inv.error.status ?? 500, 'Não foi possível enviar o convite. Tente de novo.')
    id = inv.data.user.id
  }
  // cadastro fechado: o Auth trata conta sem e-mail confirmado como cadastro novo e recusa o código e o Google; o convite vale como confirmação
  if (!found?.email_confirmed_at) {
    const c = await admin.auth.admin.updateUserById(id, { email_confirm: true })
    if (c.error) return fail(500, 'Não foi possível enviar o convite. Tente de novo.')
  }

  try {
    await sql`insert into public.links (user_id, gestor_id, status) values (${id}, ${user.id}, 'pending')`
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return fail(409, TAKEN)
    throw e
  }
  return reply(200, JSON.stringify({ user_id: id }))
}))
