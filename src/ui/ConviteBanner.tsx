import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useActingOwner } from '../cloud/actingOwner'
import { useSession } from '../cloud/session'
import { supabase } from '../cloud/supabase'
import { BANNER } from './Atualizacao'

/** O que a pessoa autoriza ao aceitar um gestor: o mesmo texto aqui e em Configurações › Acompanhamento. */
export const AVISO_GESTOR = 'Se aceitar, vai poder ver e editar todos os seus dados, inclusive trocar ou apagar as chaves da Pluggy e da Binance.'

/** Convite de acompanhamento esperando resposta: aparece no topo de qualquer tela para quem foi convidado. Desvincular depois fica em Configurações › Acompanhamento. */
export function ConviteBanner() {
  const me = useSession()?.userId
  const { isSelf, names } = useActingOwner()
  const [gestor, setGestor] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!me) return
    let cancelled = false
    // sem a leitura não há aviso: o convite continua em Configurações
    void supabase.from('links').select('gestor_id').eq('user_id', me).eq('status', 'pending').maybeSingle().then(({ data }) => { if (!cancelled) setGestor(data?.gestor_id ?? null) })
    return () => { cancelled = true }
  }, [me])

  if (!me || !gestor || !isSelf) return null
  const name = names.get(gestor) ?? 'Alguém'

  const answer = async (accept: boolean) => {
    setBusy(true); setError(null)
    const links = supabase.from('links')
    const { error } = await (accept ? links.update({ status: 'active' }) : links.delete()).eq('user_id', me)
    setBusy(false)
    if (error) setError(accept ? 'Não foi possível aceitar o convite. Tente de novo.' : 'Não foi possível recusar o convite. Tente de novo.')
    else setGestor(null)
  }

  return (
    <div className={BANNER} role="status">
      {confirm ? (
        <>
          <span className="text-foreground">Recusar o convite de {name}?</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Cancelar</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void answer(false)}>Recusar</Button>
          </span>
        </>
      ) : (
        <>
          <span><b className="font-semibold text-foreground">{name} quer acompanhar suas finanças.</b> {AVISO_GESTOR}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>Recusar</Button>
            <Button size="sm" disabled={busy} onClick={() => void answer(true)}>Aceitar</Button>
          </span>
        </>
      )}
      {error && <span role="alert" className="text-destructive">{error}</span>}
    </div>
  )
}
