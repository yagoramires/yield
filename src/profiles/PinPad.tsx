import { Delete, Timer } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Avatar } from './ProfileAvatar'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PIN_LEN, formatWait, nowSecs, pinKey } from './pin'
import type { Profile } from './profiles'

interface Props {
  title: string
  profile?: Profile
  /** Fim da espera (segundos desde a época); enquanto não passa, o teclado fica desligado. */
  until?: number | null
  message?: string | null
  onComplete(pin: string): void | Promise<void>
  onBack?(): void
  footer?: ReactNode
  /** Na tela do PIN o título é o h1 da página; dentro de Configurações fica um texto. */
  heading?: boolean
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

const TITLE = 'm-0 text-base font-semibold text-foreground'
const KEY = 'h-14.5 rounded-full border bg-card text-xl text-foreground shadow-none hover:border-input hover:bg-card focus-visible:border-primary disabled:opacity-30 dark:bg-card'
const ALT = 'h-14.5 rounded-full text-xs text-muted-foreground'

export function PinPad({ title, profile, until = null, message = null, onComplete, onBack, footer, heading = false }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(nowSecs)
  const locked = until !== null && until > now
  // durante a conferência só ignora as teclas: desligar o botão tiraria o foco dele
  const off = locked || busy

  // o relógio local conta a espera; ao chegar no `until` o teclado volta sozinho
  useEffect(() => { setNow(nowSecs()) }, [until])
  useEffect(() => {
    if (!locked) return
    const t = setInterval(() => setNow(nowSecs()), 1000)
    return () => clearInterval(t)
  }, [locked])
  // a tecla com foco fica desligada na espera: o foco vai para o que ainda funciona ("Esqueci o PIN" ou "Voltar")
  useEffect(() => { if (locked) box.current?.querySelector<HTMLElement>('[data-pin-alt]:not(:disabled)')?.focus() }, [locked])

  function press(key: string) {
    if (off) return
    const next = pinKey(pin, key)
    if (next.length < PIN_LEN) { setPin(next); return }
    setPin(next)
    setBusy(true)
    void Promise.resolve()
      .then(() => onComplete(next))
      .finally(() => { setPin(''); setBusy(false) })
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // num campo de texto (ou com atalho) a tecla é de outra coisa
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'Backspace' || /^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key) }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [pin, off, onComplete]) // eslint-disable-line react-hooks/exhaustive-deps

  const waitAnnounce = until === null ? '' : `Muitas tentativas erradas. Tente de novo às ${new Date(until * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`

  return (
    <div className="flex flex-col items-center gap-4.5" ref={box}>
      {profile && <Avatar profile={profile} size={64} />}
      {heading ? <h1 className={TITLE}>{title}</h1> : <div className={TITLE}>{title}</div>}
      <div className="flex gap-3.5">
        <span className="sr-only" aria-live="polite">{pin.length} de {PIN_LEN} dígitos</span>
        {Array.from({ length: PIN_LEN }, (_, i) => <i key={i} aria-hidden className={cn('size-3.5 rounded-full border-[1.5px] border-input', i < pin.length && 'border-primary bg-primary')} />)}
      </div>
      {/* aviso único para leitor de tela: a contagem visível muda a cada segundo e não deve ser lida a cada tique */}
      <div className="sr-only" role="status">{locked ? waitAnnounce : message}</div>
      {locked ? (
        <div className="flex max-w-82.5 flex-wrap items-center justify-center gap-1.5 rounded-lg border border-s-duvida/30 bg-s-duvida/10 px-4 py-3 text-center text-sm text-s-duvida"><Timer size={15} aria-hidden /> Muitas tentativas erradas. Tente de novo em <b>{formatWait(until - now)}</b></div>
      ) : message && <div className="max-w-82.5 text-center text-xs text-destructive">{message}</div>}
      <div className="grid grid-cols-[repeat(3,58px)] gap-2.5" role="group" aria-label="Teclado do PIN">
        {DIGITS.map(d => <Button key={d} type="button" variant="outline" className={KEY} disabled={locked} onClick={() => press(d)}>{d}</Button>)}
        {onBack ? <Button type="button" variant="ghost" data-pin-alt className={ALT} onClick={onBack}>Voltar</Button> : <span />}
        <Button type="button" variant="outline" className={KEY} disabled={locked} onClick={() => press('0')}>0</Button>
        <Button type="button" variant="ghost" data-pin-alt className={ALT} disabled={locked} aria-label="Apagar dígito" onClick={() => press('Backspace')}><Delete className="size-4.5" aria-hidden /></Button>
      </div>
      {footer}
    </div>
  )
}
