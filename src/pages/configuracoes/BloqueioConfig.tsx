import { useEffect, useState } from 'react'
import { PinPad } from '../../ui/Bloqueio'
import { bioAvailable, bioName, checkPin, createLock, disableBio, enableBio, MAX_TRIES, PIN_LENGTH, readLock, removeLock } from '../../ui/pin'
import { SettingItem } from '@/components/SettingRow'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/** PIN para abrir o app neste aparelho e, onde houver, Face ID ou digital. */
export function BloqueioConfig({ userId }: { userId: string }) {
  const [lock, setLock] = useState(() => readLock(userId))
  const [step, setStep] = useState<'novo' | 'repetir' | 'desativar' | null>(null)
  const [first, setFirst] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [bio, setBio] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { void bioAvailable().then(setBio) }, [])
  const refresh = () => setLock(readLock(userId))
  const go = (s: typeof step) => { setStep(s); setError(null) }

  async function pin(p: string) {
    if (step === 'novo') { setFirst(p); return go('repetir') }
    if (step === 'repetir') {
      if (p !== first) { setStep('novo'); return setError('Os dois não bateram. Escolha o PIN de novo.') }
      try { await createLock(userId, p) } catch { return setError('Este navegador não deixou guardar o PIN.') }
    } else {
      if (!await checkPin(userId, p)) {
        refresh()
        return setError((readLock(userId)?.tries ?? 0) >= MAX_TRIES ? 'Muitas tentativas erradas. Saia da conta e entre de novo.' : 'PIN errado.')
      }
      removeLock()
    }
    refresh(); go(null)
  }
  async function toggleBio(on: boolean) {
    setBusy(true); setError(null)
    try { if (on) await enableBio(userId); else disableBio(userId) } catch { setError(`Não foi possível ligar o ${bioName()}. Tente de novo.`) }
    refresh(); setBusy(false)
  }

  const title = step === 'desativar' ? 'Digite seu PIN' : step === 'repetir' ? 'Repita o PIN' : `Escolha um PIN de ${PIN_LENGTH} dígitos`
  return (
    <div className="flex flex-col gap-5">
      <SettingItem title="Pedir PIN ao abrir" sub="Também depois de 1 minuto fora do app. Vale só neste aparelho. Se esquecer, entre de novo com seu e-mail.">
        {lock ? <Button size="sm" variant="outline" onClick={() => go('desativar')}>Desativar</Button> : <Button size="sm" variant="outline" onClick={() => go('novo')}>Criar PIN</Button>}
      </SettingItem>
      {lock && bio && (
        <SettingItem title={<Label htmlFor="bloqueio-bio" className="font-semibold">Desbloquear com {bioName()}</Label>}>
          <Switch id="bloqueio-bio" checked={lock.cred !== null} disabled={busy} onCheckedChange={v => void toggleBio(v)} />
        </SettingItem>
      )}
      {error && !step && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Dialog open={step !== null} onOpenChange={o => { if (!o) go(null) }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{step === 'desativar' ? 'Para o yield abrir sem bloqueio neste aparelho.' : 'Ele abre o yield neste aparelho.'}</DialogDescription>
          </DialogHeader>
          <PinPad onPin={pin} disabled={step === 'desativar' && (lock?.tries ?? 0) >= MAX_TRIES} />
          {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
