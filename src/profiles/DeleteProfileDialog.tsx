import { invoke } from '@tauri-apps/api/core'
import { appConfigDir } from '@tauri-apps/api/path'
import { useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { deleteActive } from './active'
import { Avatar } from './ProfileAvatar'
import { deleteConfirmed, type Profile } from './profiles'
import { saveProfiles } from './store'

interface Props {
  profile: Profile
  profiles: Profile[]
  /** Fecha o banco do perfil antes de apagar; na tela do PIN ele nem chegou a abrir. */
  close(): Promise<void>
  onCancel(): void
  /** `next`: o primeiro da lista sem o perfil apagado, que vira o ativo. */
  onDeleted(next: Profile): void
}

/** Confirma e apaga o perfil ativo. */
export function DeleteProfileDialog({ profile, profiles, close, onCancel, onDeleted }: Props) {
  const next = profiles.find(p => p.id !== profile.id)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // o perfil já saiu da lista, mas algo ficou para trás: só resta seguir
  const [leftover, setLeftover] = useState<string | null>(null)
  const locked = busy || leftover !== null

  async function apagar(e: React.FormEvent) {
    e.preventDefault()
    if (locked || !deleteConfirmed(typed, profile)) return
    setBusy(true)
    setError(null)
    // a lista vai direto para o disco, sem o contexto: trocar o perfil do contexto faria o app abrir o banco do próximo
    const fail = await deleteActive(profiles, profile, {
      save: saveProfiles,
      close,
      activate: p => invoke('profile_activate', { id: p.id, dbFile: p.dbFile }),
      removeFiles: p => invoke<string | null>('profile_remove_files', { id: p.id, dbFile: p.dbFile }),
      folder: appConfigDir,
    })
    if (!fail) return onDeleted(next!)
    setBusy(false)
    if (fail.listed) setError(fail.message)
    else setLeftover(fail.message)
  }

  return (
    <Dialog open onOpenChange={o => { if (!o && !locked) onCancel() }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="block max-h-[calc(100%-2rem)] overflow-auto bg-card p-4 sm:max-w-[520px]">
        <DialogTitle className="mb-3.5 text-base">Apagar perfil</DialogTitle>
        <div className="mb-2.5 flex items-center gap-2.5">
          <Avatar profile={profile} size={40} />
          <b className="font-semibold text-foreground">{profile.name}</b>
        </div>
        <p className="mb-3 text-sm leading-normal text-muted-foreground">Apaga todos os dados deste perfil neste computador: lançamentos, carteira, orçamento, contas conectadas e credenciais. Não dá para desfazer. Se quiser guardar, exporte um backup antes.</p>
        {leftover ? (
          <>
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{leftover}</div>
            <div className="mt-3 flex justify-end gap-2">
              <Button type="button" size="sm" autoFocus onClick={() => onDeleted(next!)}>Continuar</Button>
            </div>
          </>
        ) : (
          <form onSubmit={e => void apagar(e)}>
            <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">
              Digite {profile.name} para confirmar
              <Input className="h-8" autoFocus autoComplete="off" value={typed} disabled={busy} onChange={e => setTyped(e.target.value)} />
            </Label>
            {error && <div className="mt-2 text-xs text-destructive" role="alert">{error}</div>}
            <div className="mt-3 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCancel}>Cancelar</Button>
              <Button type="submit" variant="destructive" size="sm" disabled={busy || !deleteConfirmed(typed, profile)}>{busy ? 'Apagando…' : 'Apagar perfil'}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
