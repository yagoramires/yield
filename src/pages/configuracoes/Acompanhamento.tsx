import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { invite } from '../../cloud/functions'
import { useSession } from '../../cloud/session'
import { supabase } from '../../cloud/supabase'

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

  return (
    <div className="card">
      <b style={{ color: 'var(--strong)' }}>Acompanhamento</b>
      {links === null ? <div className="muted" style={{ marginTop: 4 }}>{error ?? '…'}</div> : (
        <>
          {mine ? (
            <div className="row" style={{ marginTop: 8 }}>
              <span className="t2">{mine.status === 'active' ? `Acompanhado por ${name(mine.gestor_id)}` : `${name(mine.gestor_id)} quer acompanhar suas finanças`}</span>
              {!confirm && (
                <div className="btns">
                  {mine.status === 'pending' && <button className="b pri" disabled={!!busy} onClick={() => void run('accept', () => must(supabase.from('links').update({ status: 'active' }).eq('user_id', me!)), 'Não foi possível aceitar o convite.')}>Aceitar</button>}
                  <button className="b ghost" disabled={!!busy} onClick={() => setConfirm(true)}>{mine.status === 'pending' ? 'Recusar' : 'Desvincular'}</button>
                </div>
              )}
            </div>
          ) : !isGestor && <div className="muted" style={{ marginTop: 4 }}>Ninguém acompanha suas finanças. Quem tem conta de gestor pode convidar você pelo seu e-mail.</div>}
          {mine && confirm && (
            <div className="note" style={{ marginTop: 8 }}>
              {mine.status === 'pending' ? `Recusar o convite de ${name(mine.gestor_id)}?` : `${name(mine.gestor_id)} deixa de ver e editar seus dados. Para voltar, precisa de um convite novo.`}
              <div className="btns" style={{ marginTop: 8 }}>
                <button className="b" disabled={!!busy} onClick={() => setConfirm(false)}>Cancelar</button>
                <button className="b pri" disabled={!!busy} onClick={() => void unlink()}>{mine.status === 'pending' ? 'Recusar' : 'Desvincular'}</button>
              </div>
            </div>
          )}

          {isGestor && (
            <>
              <div className="muted" style={{ margin: '4px 0 10px' }}>Convide pelo e-mail quem você vai acompanhar. A pessoa entra no Yield com esse e-mail e aceita o convite aqui.</div>
              <form onSubmit={send}>
                <label className="field"><span>Nome</span><input className="in" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
                <label className="field" style={{ marginTop: 6 }}><span>E-mail</span><input className="in" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
                <div className="btns" style={{ marginTop: 6 }}><button className="b pri" disabled={!!busy}>{busy === 'invite' ? 'Enviando…' : 'Convidar'}</button></div>
              </form>
              {sent && <div className="muted" style={{ marginTop: 6 }}>Convite enviado para {sent}.</div>}
              {invited.length > 0 && (
                <div className="conn-list" style={{ marginTop: 10 }}>
                  {invited.map(l => (
                    <div className="conn-row" key={l.user_id}>
                      <span className="grow">{name(l.user_id)}</span>
                      {l.status === 'active' ? <span className="pill ok">ativo</span> : <>
                        <span className="pill warn">pendente</span>
                        <button className="b ghost sm" disabled={!!busy} onClick={() => void run(`cancel:${l.user_id}`, () => must(supabase.from('links').delete().eq('user_id', l.user_id)), 'Não foi possível cancelar o convite.')}>Cancelar convite</button>
                      </>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          {error && <div className="note" style={{ marginTop: 8 }}>{error}</div>}
        </>
      )}
    </div>
  )
}
