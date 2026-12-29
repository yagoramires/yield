import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { invite } from '../../cloud/functions'
import { useSession } from '../../cloud/session'
import { supabase } from '../../cloud/supabase'
import { AVISO_GESTOR } from '../../ui/ConviteBanner'
import { Carregando } from '@/components/Carregando'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'

interface Link { user_id: string; gestor_id: string; status: 'pending' | 'active' }

// o RLS decide: links e profiles trazem só os meus vínculos e os nomes de quem está neles; só a pessoa ativa o próprio vínculo
const must = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> => {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return data
}

/** Gestor convida pelo e-mail, vê e cancela os convites; quem é acompanhado aceita, recusa ou desvincula. */
export function Acompanhamento() {
  const me = useSession()?.userId
  const [links, setLinks] = useState<Link[] | null>(null)
  const [people, setPeople] = useState<{ id: string; name: string; is_gestor: boolean }[]>([])
  const [form, setForm] = useState({ name: '', email: '' })
  const [sent, setSent] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState<string | null>(null) // a ação em andamento: 'invite', 'accept', 'unlink' ou 'cancel:<pessoa>'
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([
        must(supabase.from('links').select('user_id, gestor_id, status').order('created_at')),
        must(supabase.from('profiles').select('id, name, is_gestor')),
      ])
      setLinks((l ?? []) as Link[]); setPeople(p ?? [])
    } catch { setError('Não foi possível carregar o acompanhamento.') }
  }, [])
  useEffect(() => { if (me) void load() }, [me, load])

  /** `fail`: texto no lugar do erro do PostgREST (em inglês); sem ele, a mensagem da função `invite`, que já vem em pt-BR. */
  async function run(key: string, f: () => Promise<unknown>, fail?: string) {
    setBusy(key); setError(null)
    try { await f() } catch (e) { setError(fail ?? (e instanceof Error ? e.message : String(e))); return } finally { setBusy(null) }
    await load()
  }

  const name = (id: string) => people.find(p => p.id === id)?.name ?? '…'
  const isGestor = people.find(p => p.id === me)?.is_gestor ?? false
  const mine = links?.find(l => l.user_id === me)
  const invited = links?.filter(l => l.gestor_id === me) ?? []

  const send = (e: FormEvent) => {
    e.preventDefault()
    const email = form.email.trim()
    setSent(null)
    void run('invite', async () => { await invite(email, form.name.trim()); setSent(email); setForm({ name: '', email: '' }) })
  }
  const unlink = () => run('unlink', async () => { await must(supabase.from('links').delete().eq('user_id', me!)); setConfirm(false) },
    mine?.status === 'pending' ? 'Não foi possível recusar o convite.' : 'Não foi possível desvincular.')

  const MUTED = 'text-sm text-muted-foreground'
  const ALERT = 'rounded-2xl bg-aviso px-4 py-3 text-sm text-s-duvida'
  return (
    <div className="flex flex-col gap-3">
      {links === null ? error ? <p className={MUTED}>{error}</p> : <Carregando label="Carregando o acompanhamento…" className="flex flex-col gap-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-2/5" /></Carregando> : (
        <>
          {mine ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-foreground">{mine.status === 'active' ? `Acompanhado por ${name(mine.gestor_id)}` : `${name(mine.gestor_id)} quer acompanhar suas finanças`}</span>
              {!confirm && (
                <div className="flex flex-wrap gap-2">
                  {mine.status === 'pending' && <Button size="sm" disabled={!!busy} onClick={() => void run('accept', () => must(supabase.from('links').update({ status: 'active' }).eq('user_id', me!)), 'Não foi possível aceitar o convite.')}>Aceitar</Button>}
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setConfirm(true)}>{mine.status === 'pending' ? 'Recusar' : 'Desvincular'}</Button>
                </div>
              )}
            </div>
          ) : !isGestor && <p className={MUTED}>Ninguém acompanha suas finanças. Quem tem conta de gestor pode convidar você pelo seu e-mail.</p>}
          {mine?.status === 'pending' && !confirm && <p className={MUTED}>{AVISO_GESTOR}</p>}
          {mine && confirm && (
            <div className={ALERT}>
              {mine.status === 'pending' ? `Recusar o convite de ${name(mine.gestor_id)}?` : `${name(mine.gestor_id)} deixa de ver e editar seus dados. Para voltar, precisa de um convite novo.`}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setConfirm(false)}>Cancelar</Button>
                <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => void unlink()}>{mine.status === 'pending' ? 'Recusar' : 'Desvincular'}</Button>
              </div>
            </div>
          )}

          {isGestor && (
            <>
              <p className={MUTED}>Convide pelo e-mail quem você vai acompanhar. A pessoa entra no yield com esse e-mail e aceita o convite aqui.</p>
              <form onSubmit={send} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div className="flex flex-col gap-1.5"><Label htmlFor="ac-nome">Nome</Label><Input id="ac-nome" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
                <div className="flex flex-col gap-1.5"><Label htmlFor="ac-email">E-mail</Label><Input id="ac-email" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
                <Button disabled={!!busy}>{busy === 'invite' ? 'Enviando…' : 'Convidar'}</Button>
              </form>
              {sent && <p className={MUTED}>Convite enviado para {sent}.</p>}
              {invited.length > 0 && (
                <div className="divide-y">
                  {invited.map(l => (
                    <div className="flex items-center gap-2 py-2.5" key={l.user_id}>
                      <span className="min-w-0 flex-1 truncate text-sm">{name(l.user_id)}</span>
                      {l.status === 'active' ? <Badge variant="ok">ativo</Badge> : <>
                        <Badge variant="aviso">pendente</Badge>
                        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void run(`cancel:${l.user_id}`, () => must(supabase.from('links').delete().eq('user_id', l.user_id)), 'Não foi possível cancelar o convite.')}>Cancelar convite</Button>
                      </>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {error && <div role="alert" className={ALERT}>{error}</div>}
        </>
      )}
    </div>
  )
}
