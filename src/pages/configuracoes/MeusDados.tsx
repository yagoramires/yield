import { useState } from 'react'
import { useActingOwner } from '../../cloud/actingOwner'
import { deleteAccount } from '../../cloud/functions'
import { authErrorText } from '../../cloud/session'
import { supabase } from '../../cloud/supabase'
import { BRT_OFFSET_MIN } from '../../domain/calendar'
import { useData } from '../../state/DataProvider'
import { SettingItem } from '@/components/SettingRow'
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
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [verified, setVerified] = useState(false) // o código só vale uma vez: se apagar falhar, a nova tentativa não o confere de novo
  const [busy, setBusy] = useState<'export' | 'code' | 'delete' | null>(null)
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
  const close = () => { setAsking(false); setTyped(''); setSentTo(null); setCode(''); setVerified(false); setError(null) }
  async function sendCode() {
    setBusy('code'); setError(null)
    try {
      const email = (await supabase.auth.getSession()).data.session?.user.email
      if (!email) throw new Error('sem e-mail')
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      if (error) throw error
      setSentTo(email); setCode(''); setVerified(false)
    } catch { setError('Não foi possível enviar o código. Espere um minuto e tente de novo.') } finally { setBusy(null) }
  }
  async function remove() {
    setBusy('delete'); setError(null)
    if (!verified) {
      const { error } = await supabase.auth.verifyOtp({ email: sentTo!, token: code, type: 'email' })
      if (error) { setError(error.code === 'otp_expired' ? authErrorText(error) : 'Não foi possível conferir o código. Tente de novo.'); setBusy(null); return }
      setVerified(true)
    }
    try { await deleteAccount() } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível apagar a conta.'); setBusy(null); return }
    await supabase.auth.signOut() // a conta já não existe: o token some e o app volta para o Login
  }

  if (!isSelf) return <p className="text-sm text-muted-foreground">Volte para a sua conta para baixar ou apagar os seus dados.</p>
  return (
    <div className="flex flex-col gap-5">
      <SettingItem title="Baixar uma cópia" sub="Tudo que é seu, em um arquivo JSON"><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void download()}>{busy === 'export' ? 'Baixando…' : 'Baixar'}</Button></SettingItem>
      <SettingItem title="Apagar minha conta" sub="Apaga tudo e não tem volta">{!asking && <Button size="sm" variant="outline" className="text-destructive" disabled={busy !== null} onClick={() => setAsking(true)}>Apagar conta</Button>}</SettingItem>
      {asking && (
        <div className="flex flex-col gap-2 rounded-2xl bg-destructive/10 px-4 py-3">
          <p className="text-sm text-foreground">Isso apaga a sua conta e todos os seus dados, sem volta. {sentTo === null ? `Para continuar, digite ${CONFIRM}: vamos enviar um código para o seu e-mail.` : `Enviamos um código para ${sentTo}. Digite os 6 números para confirmar.`}</p>
          <div className="flex flex-wrap gap-2">
            {sentTo === null ? (
              <>
                <Input className="w-40" aria-label={`Digite ${CONFIRM}`} value={typed} onChange={e => setTyped(e.target.value)} />
                <Button variant="destructive" disabled={typed !== CONFIRM || busy !== null} onClick={() => void sendCode()}>{busy === 'code' ? 'Enviando…' : 'Enviar código'}</Button>
              </>
            ) : (
              <>
                <Input className="w-40 font-mono tabular-nums" aria-label="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
                <Button variant="destructive" disabled={code.length !== 6 || busy !== null} onClick={() => void remove()}>{busy === 'delete' ? 'Apagando…' : 'Apagar para sempre'}</Button>
                <Button variant="ghost" disabled={busy !== null} onClick={() => void sendCode()}>{busy === 'code' ? 'Enviando…' : 'Reenviar código'}</Button>
              </>
            )}
            <Button variant="ghost" disabled={busy !== null} onClick={close}>Cancelar</Button>
          </div>
        </div>
      )}
      {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
    </div>
  )
}
