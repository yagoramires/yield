import { useState } from 'react'
import { useActingOwner } from '../../cloud/actingOwner'
import { deleteAccount } from '../../cloud/functions'
import { supabase } from '../../cloud/supabase'
import { BRT_OFFSET_MIN } from '../../domain/calendar'
import { useData } from '../../state/DataProvider'

const CONFIRM = 'APAGAR'
/** Hoje em Brasília (YYYY-MM-DD) para o nome do arquivo. */
export const exportName = (now = Date.now()) => `yield-${new Date(now + BRT_OFFSET_MIN * 60_000).toISOString().slice(0, 10)}.json`

/** Dados da própria pessoa: baixar tudo em JSON e apagar a conta. Escondido enquanto o gestor vê como outra pessoa. */
export function MeusDados() {
  const { isSelf } = useActingOwner()
  const { api } = useData()
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState<'export' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function download() {
    setBusy('export'); setError(null)
    try {
      const all = await api.exportData.exportAll()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }))
      a.download = exportName()
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 0) // revogar na hora pode cancelar o download em alguns navegadores
    } catch { setError('Não foi possível baixar os dados. Tente de novo.') } finally { setBusy(null) }
  }
  async function remove() {
    setBusy('delete'); setError(null)
    try { await deleteAccount() } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível apagar a conta.'); setBusy(null); return }
    await supabase.auth.signOut() // a conta já não existe: o token some e o app volta para o Login
  }

  if (!isSelf) return <div className="card"><b style={{ color: 'var(--strong)' }}>Meus dados</b><div className="muted" style={{ marginTop: 4 }}>Volte para a sua conta para baixar ou apagar os seus dados.</div></div>
  return (
    <div className="card">
      <b style={{ color: 'var(--strong)' }}>Meus dados</b>
      <div className="muted" style={{ margin: '4px 0 10px' }}>Os dados são seus: baixe uma cópia completa ou apague a conta.</div>
      <div className="btns">
        <button className="b" disabled={busy !== null} onClick={() => void download()}>{busy === 'export' ? 'Baixando…' : 'Baixar meus dados (JSON)'}</button>
        {!asking && <button className="b ghost" disabled={busy !== null} onClick={() => setAsking(true)}>Apagar minha conta</button>}
      </div>
      {asking && (
        <div style={{ marginTop: 12 }}>
          <div className="t2">Isso apaga a sua conta e todos os seus dados, sem volta. Para confirmar, digite {CONFIRM}.</div>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="in" aria-label={`Digite ${CONFIRM}`} value={typed} onChange={e => setTyped(e.target.value)} />
            <button className="b" disabled={typed !== CONFIRM || busy !== null} onClick={() => void remove()}>{busy === 'delete' ? 'Apagando…' : 'Apagar para sempre'}</button>
            <button className="b ghost" disabled={busy !== null} onClick={() => { setAsking(false); setTyped('') }}>Cancelar</button>
          </div>
        </div>
      )}
      {error && <div className="pill bad" role="alert" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  )
}
