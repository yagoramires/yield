import { Delete, ScanFace } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { supabase } from '../cloud/supabase'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { isDesktop } from './Atualizacao'
import { AWAY_MS, bioName, checkBio, checkPin, MAX_TRIES, PIN_LENGTH, readLock, removeLock } from './pin'
import { Logo } from './Sidebar'

/** Teclado de PIN: chama `onPin` ao completar os dígitos e limpa depois da resposta. Aceita também o teclado do computador. */
export function PinPad({ onPin, disabled = false, bio }: { onPin(pin: string): Promise<void> | void; disabled?: boolean; /** tecla da esquerda do zero: rosto ou digital */ bio?: { name: string; ask(): void } }) {
  const [pin, setPin] = useState('')
  const type = async (d: string) => {
    if (disabled || pin.length >= PIN_LENGTH) return
    setPin(pin + d)
    if (pin.length + 1 === PIN_LENGTH) { try { await onPin(pin + d) } finally { setPin('') } }
  }
  const back = () => { if (pin.length < PIN_LENGTH) setPin(pin.slice(0, -1)) }
  // só com o foco aqui dentro: outra janela com teclado aberta por baixo não pode receber o PIN
  const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) void type(e.key); else if (e.key === 'Backspace') back() }
  const tecla = 'size-18 touch-manipulation justify-self-center rounded-full bg-card text-2xl font-semibold shadow-sm hover:bg-accent'
  return (
    <div className="flex flex-col items-center gap-6" onKeyDown={key}>
      <div className="flex gap-4" role="status" aria-label={`${pin.length} de ${PIN_LENGTH} dígitos`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => <span key={i} className={cn('size-3 rounded-full border-[1.5px] border-muted-foreground', i < pin.length && 'border-primary bg-primary')} />)}
      </div>
      <div className="grid w-64 grid-cols-3 gap-x-5 gap-y-3.5">
        {[...'123456789'].map(d => <Button key={d} type="button" variant="secondary" className={tecla} disabled={disabled} onClick={() => void type(d)}>{d}</Button>)}
        {bio ? <Button type="button" variant="secondary" className={tecla} disabled={disabled} aria-label={`Usar ${bio.name}`} onClick={bio.ask}><ScanFace className="size-6" /></Button> : <span />}
        <Button type="button" variant="secondary" className={tecla} disabled={disabled} onClick={() => void type('0')}>0</Button>
        <Button type="button" variant="secondary" className={tecla} disabled={disabled} aria-label="Apagar" onClick={back}><Delete className="size-6" /></Button>
      </div>
    </div>
  )
}

function Tela({ userId, onUnlock }: { userId: string; onUnlock(): void }) {
  const lock = readLock(userId)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [blocked, setBlocked] = useState((lock?.tries ?? 0) >= MAX_TRIES)

  const bio = useCallback(async () => { if (await checkBio(userId)) onUnlock() }, [userId, onUnlock])
  // já pede o rosto ao abrir; o iPhone pode exigir um toque antes, e aí fica o botão
  const asked = useRef(false)
  useEffect(() => { if (!asked.current) { asked.current = true; void bio() } }, [bio])

  async function pin(p: string) {
    if (await checkPin(userId, p)) return onUnlock()
    const left = MAX_TRIES - (readLock(userId)?.tries ?? MAX_TRIES)
    setBlocked(left <= 0)
    setError(left > 0 ? `PIN errado. ${left === 1 ? 'Falta 1 tentativa' : `Faltam ${left} tentativas`}.` : null)
  }
  async function forgot() {
    setLeaving(true); setError(null)
    // o PIN só é apagado com a sessão já fora do aparelho (ela sai mesmo sem internet): antes disso, abriria o app sem PIN
    await supabase.auth.signOut({ scope: 'local' }).catch(() => null)
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: true } }))
    if (data.session) { setError('Não foi possível sair. Tente de novo.'); setLeaving(false) } else removeLock()
  }

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-6">
      <Logo className="text-3xl" />
      <div className="flex flex-col items-center gap-1 text-center">
        <DialogTitle className="text-kpi font-semibold tracking-tight">{blocked ? 'yield bloqueado' : 'Digite seu PIN'}</DialogTitle>
        <DialogDescription className={cn(!blocked && 'sr-only')}>{blocked ? `Foram muitas tentativas erradas. ${lock?.cred ? `Use ${bioName() === 'Face ID' ? 'o Face ID' : 'a biometria'} ou entre` : 'Entre'} de novo com seu e-mail para criar outro PIN.` : 'O yield está bloqueado neste aparelho.'}</DialogDescription>
      </div>
      {!blocked && <PinPad onPin={pin} disabled={leaving} bio={lock?.cred ? { name: bioName(), ask: () => void bio() } : undefined} />}
      {blocked && lock?.cred && <Button type="button" variant="outline" disabled={leaving} onClick={() => void bio()}><ScanFace aria-hidden />Usar {bioName()}</Button>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="button" variant={blocked ? 'default' : 'ghost'} disabled={leaving} onClick={() => void forgot()}>{blocked ? 'Entrar de novo' : 'Esqueci o PIN'}</Button>
    </div>
  )
}

/** Guarda o app atrás do PIN, se a pessoa criou um: ao abrir nada é carregado antes de desbloquear; ao voltar de longe a tela fica como estava, coberta. */
export function Bloqueio({ userId, children }: { userId: string; children: ReactNode }) {
  const [locked, setLocked] = useState(() => !isDesktop && readLock(userId) !== null)
  const [opened, setOpened] = useState(!locked)
  useEffect(() => {
    let hiddenAt: number | null = null
    const change = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else { if (hiddenAt !== null && Date.now() - hiddenAt > AWAY_MS && !isDesktop && readLock(userId)) setLocked(true); hiddenAt = null }
    }
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [userId])
  const unlock = useCallback(() => { setLocked(false); setOpened(true) }, [])
  return (
    <>
      {opened && children}
      {/* Dialog: fica por cima até de outra janela que estava aberta, e tira dela o foco e o clique */}
      <Dialog open={locked}>
        <DialogContent showCloseButton={false}
          className="inset-0 h-svh max-w-none translate-x-0 translate-y-0 place-items-center overflow-auto rounded-none bg-background border-0 data-[state=closed]:animate-none data-[state=open]:animate-none sm:max-w-none">
          <Tela userId={userId} onUnlock={unlock} />
        </DialogContent>
      </Dialog>
    </>
  )
}
