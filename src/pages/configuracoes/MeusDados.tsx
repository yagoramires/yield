import { useState } from 'react'
import { useActingOwner } from '../../cloud/actingOwner'
import { deleteAccount } from '../../cloud/functions'
import { supabase } from '../../cloud/supabase'
import { BRT_OFFSET_MIN } from '../../domain/calendar'
import { useData } from '../../state/DataProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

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

  if (!isSelf) return <p className="text-sm text-muted-foreground">Volte para a sua conta para baixar ou apagar os seus dados.</p>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">Os dados são seus: baixe uma cópia completa ou apague a conta.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void download()}>{busy === 'export' ? 'Baixando…' : 'Baixar meus dados (JSON)'}</Button>
        {!asking && <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => setAsking(true)}>Apagar minha conta</Button>}
      </div>
      {asking && (
        <div className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3">
          <p className="text-sm text-foreground">Isso apaga a sua conta e todos os seus dados, sem volta. Para confirmar, digite {CONFIRM}.</p>
          <div className="flex flex-wrap gap-2">
            <Input className="h-8 w-40" aria-label={`Digite ${CONFIRM}`} value={typed} onChange={e => setTyped(e.target.value)} />
            <Button size="sm" variant="destructive" disabled={typed !== CONFIRM || busy !== null} onClick={() => void remove()}>{busy === 'delete' ? 'Apagando…' : 'Apagar para sempre'}</Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => { setAsking(false); setTyped('') }}>Cancelar</Button>
          </div>
        </div>
      )}
      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
    </div>
  )
}
