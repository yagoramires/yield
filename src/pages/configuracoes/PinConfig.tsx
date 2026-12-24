import { invoke } from '@tauri-apps/api/core'
import { Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { openDb } from '../../db/client'
import { useProfiles } from '../../profiles/Gate'
import { PinPad } from '../../profiles/PinPad'
import { pinEntered, pinTitle, startPin, unlock, unlockMessage, type PinMode, type PinStep, type Unlock } from '../../profiles/pin'
import type { Profile } from '../../profiles/profiles'
import { BackupExport } from './BackupExport'
import { errText } from '../../domain/text'
import { Button } from '@/components/ui/button'

/** Teclado que confere o PIN atual no Rust (conta no limite de tentativas); `onOk` só depois de acertar. */
export function CurrentPin({ profile, title = 'Digite o PIN atual', onOk, onCancel }: { profile: Profile; title?: string; onOk(pin: string): void; onCancel(): void }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [until, setUntil] = useState<number | null>(null)
  const check = async (pin: string) => {
    try {
      const r = await unlock(profile, pin)
      if (r.kind === 'ok') return onOk(pin)
      setMsg(unlockMessage(r)); setUntil(r.kind === 'locked' ? r.until : null)
    } catch (e) { setMsg(errText(e)) }
  }
  return <PinPad title={title} until={until} message={msg} onComplete={check} onBack={onCancel} />
}

/** Ligar, trocar e tirar o PIN do perfil aberto. O Rust troca o arquivo do banco e reabre o pool: o app segue sem recarregar. */
export function PinConfig() {
  const { profile, profiles, hasPin, setHasPin } = useProfiles()
  const [supported, setSupported] = useState<boolean | null>(null)
  const [step, setStep] = useState<PinStep | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [until, setUntil] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [backup, setBackup] = useState(false)
  const [backupMsg, setBackupMsg] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => { invoke<boolean>('pin_supported').then(setSupported, () => setSupported(false)) }, [])

  const start = (mode: PinMode) => { setStep(startPin(mode)); setMsg(null); setUntil(null); setDone(null); setBackup(false); setBackupMsg(null) }
  const close = () => { setStep(null); setMsg(null); setUntil(null) }

  const run = async (mode: PinMode, current: string, next: string) => {
    setBusy(mode === 'remove' ? 'Tirando a criptografia dos dados…' : 'Criptografando os dados…')
    const args = { id: profile.id, dbFile: profile.dbFile }
    try {
      const r: Unlock | null = mode === 'set' ? (await invoke('profile_set_pin', { ...args, pin: next }), null)
        : mode === 'change' ? await invoke<Unlock>('profile_change_pin', { ...args, current, next })
          : await invoke<Unlock>('profile_remove_pin', { ...args, current })
      if (r && r.kind !== 'ok') {
        // PIN atual errado no último passo: volta a pedi-lo, com a contagem e a espera do Rust
        setStep(startPin(mode)); setMsg(unlockMessage(r)); setUntil(r.kind === 'locked' ? r.until : null)
      } else {
        setHasPin(mode !== 'remove'); close()
        setDone(mode === 'set' ? 'PIN ligado.' : mode === 'change' ? 'PIN trocado.' : 'PIN desligado.')
      }
    } catch (e) { setStep(startPin(mode)); setMsg(`Não foi possível: ${errText(e)}`) }
    // o Rust reabre o pool depois da troca; se a reabertura falhou, tenta de novo daqui e, falhando, avisa em vez de seguir sem banco
    await openDb(profile.dbFile).catch(e => setDone(`O PIN foi alterado, mas o banco não reabriu: ${errText(e)}. Feche e abra o Yield.`))
    setBusy(null)
  }

  const entered = async (pin: string) => {
    if (!step) return
    // trocar: confere o PIN atual antes de pedir o novo, para o erro não aparecer só no fim
    if (step.mode === 'change' && step.stage === 'current') {
      const r = await unlock(profile, pin).catch(e => { setMsg(errText(e)); return null })
      if (!r) return
      if (r.kind !== 'ok') { setMsg(unlockMessage(r)); setUntil(r.kind === 'locked' ? r.until : null); return }
    }
    const r = pinEntered(step, pin)
    if ('run' in r) return run(step.mode, r.run.current, r.run.next)
    setStep(r.next); setMsg(r.message); setUntil(null)
  }

  if (supported === null) return null
  return (
    <div className="border-t pt-3.5">
      <h3 className="text-sm font-semibold text-foreground">PIN</h3>
      {!supported ? (
        <p className="mt-1 text-xs text-muted-foreground">PIN indisponível nesta instalação: o Yield não encontrou a criptografia do banco (SQLCipher).</p>
      ) : <>
        <p className="mt-1 mb-2.5 text-xs text-muted-foreground">
          {hasPin ? <><Lock size={12} aria-hidden className="inline align-[-1px]" /> Ligado: os dados deste perfil só abrem com o PIN.</> : 'Desligado. Com PIN, os dados deste perfil ficam criptografados e só abrem com ele.'}
          {profiles.length > 1 && ' O PIN é pedido ao abrir o app e ao trocar para este perfil.'}
        </p>
        {!step && !busy && (
          <div className="flex flex-wrap gap-2">
            {hasPin
              ? <><Button size="sm" variant="outline" onClick={() => start('change')}>Trocar PIN…</Button><Button size="sm" variant="ghost" onClick={() => start('remove')}>Tirar PIN…</Button></>
              : <Button size="sm" variant="outline" onClick={() => start('set')}>Ligar PIN…</Button>}
          </div>
        )}
        {done && <div className="mt-2.5 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">{done}</div>}
        {step && (
          <div className="mt-2.5 rounded-lg border bg-background/50 p-3.5">
            {step.mode === 'set' && !busy && <>
              <div className="rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida">Se esquecer o PIN, os dados deste perfil não têm como voltar: nem o Yield consegue abrir. A única saída é restaurar um backup.</div>
              <p className="mt-2 text-xs text-muted-foreground">4 dígitos protegem de quem usa este computador, não de quem copia o arquivo e testa as 10 mil combinações por fora.</p>
              {!backup && <Button size="sm" variant="outline" className="mt-2.5" onClick={() => setBackup(true)}>Fazer backup agora</Button>}
              {backup && !backupMsg && <BackupExport onBusy={setExporting} onDone={m => setBackupMsg(m)} onCancel={() => setBackup(false)} />}
              {backupMsg && <div className="mt-2.5 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">{backupMsg}</div>}
            </>}
            {busy ? <p className="mt-3 text-xs text-muted-foreground" role="status">{busy}</p>
              : !exporting && <div className="mt-4"><PinPad key={`${step.stage}-${step.first}`} title={pinTitle(step)} until={until} message={msg} onComplete={entered} onBack={close} /></div>}
          </div>
        )}
      </>}
    </div>
  )
}
