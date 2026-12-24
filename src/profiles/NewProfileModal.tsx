import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { BackupError, stageBackup } from '../db/backup'
import { createAndSwitch, createFromBackup, switchTo } from './active'
import { ProfileForm } from './ProfileForm'
import { randomId, type Profile, type ProfilesFile } from './profiles'
import { errText } from '../domain/text'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const BACKUP_FILTER = [{ name: 'Backup do Yield', extensions: ['yield', 'db'] }]

type Stage = { kind: 'new' } | { kind: 'password'; path: string; password: string } | { kind: 'restore' } | { kind: 'failed'; profile: Profile; message: string }

/** "Novo perfil": vazio, ou com os dados de um backup (o perfil novo fica sem PIN). */
export function NewProfileModal({ profiles, save, onCancel }: { profiles: Profile[]; save(next: ProfilesFile): Promise<void>; onCancel(): void }) {
  const [stage, setStage] = useState<Stage>({ kind: 'new' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const staged = useRef(false) // restore.db aberto: não fica no disco se o modal fechar antes de restaurar

  const discard = async () => { staged.current = false; await invoke('discard_restore').catch(() => {}) }
  useEffect(() => () => { if (staged.current) void invoke('discard_restore').catch(() => {}) }, [])
  const cancel = () => { void discard(); onCancel() }

  const validar = async (path: string, password: string | null) => {
    await stageBackup(path, password)
    staged.current = true
    setStage({ kind: 'restore' })
  }

  const escolher = async () => {
    setError(null)
    try {
      const path = await open({ multiple: false, directory: false, filters: BACKUP_FILTER })
      if (!path) return
      if (await invoke<boolean>('is_encrypted_backup', { path })) setStage({ kind: 'password', path, password: '' })
      else await validar(path, null)
    } catch (e) { setError(e instanceof BackupError ? e.message : `Não foi possível ler o backup: ${errText(e)}`) }
  }

  const abrirComSenha = async () => {
    if (stage.kind !== 'password') return
    setBusy(true); setError(null)
    try { await validar(stage.path, stage.password) } catch (e) { setError(e instanceof BackupError ? e.message : errText(e)) }
    setBusy(false)
  }

  const restaurar = async (v: { name: string; color: string; avatar: string | null }) => {
    const r = await createFromBackup(profiles, v, {
      save,
      activate: p => invoke('profile_activate', { id: p.id, dbFile: p.dbFile }),
      swap: () => invoke('swap_database'),
      discard,
    }, new Date().toISOString(), randomId)
    staged.current = false
    // o restore.db já foi descartado: escolher o arquivo de novo, em vez de criar um perfil vazio na segunda tentativa
    if (!r.profile) { setError(r.error); setStage({ kind: 'new' }); return }
    if (r.error) return setStage({ kind: 'failed', profile: r.profile, message: r.error })
    await switchTo(r.profile.id)
  }

  return (
    // sem Esc nem clique fora: pode haver um backup já preparado, que só o Cancelar descarta
    <Dialog open>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="block max-h-[calc(100%-2rem)] overflow-auto bg-card p-4 sm:max-w-[520px]"
        onEscapeKeyDown={e => e.preventDefault()} onInteractOutside={e => e.preventDefault()}>
        <DialogTitle className="mb-3.5 text-base">Novo perfil</DialogTitle>
        {stage.kind === 'new' && <>
          <ProfileForm others={profiles} submitLabel="Criar perfil" onSubmit={v => createAndSwitch(profiles, v, save)} onCancel={cancel} />
          <div className="mt-3.5 text-center text-xs text-muted-foreground">
            Tem um backup .yield? <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={() => void escolher()}>Restaurar de um backup…</Button>
          </div>
        </>}
        {stage.kind === 'password' && (
          <div>
            <div className="text-sm text-muted-foreground">Este backup tem senha.</div>
            <div className="mt-2 flex">
              <Input className="h-8 flex-1" type="password" autoComplete="current-password" placeholder="senha do backup" aria-label="Senha do backup" value={stage.password} autoFocus
                onChange={e => setStage({ ...stage, password: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') void abrirComSenha() }} />
            </div>
            <div className="mt-2.5 flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(null); setStage({ kind: 'new' }) }}>Voltar</Button>
              <Button size="sm" disabled={busy || !stage.password} onClick={() => void abrirComSenha()}>{busy ? 'Abrindo…' : 'Abrir'}</Button>
            </div>
          </div>
        )}
        {stage.kind === 'restore' && <>
          <div className="mb-3 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">Backup aberto. Dê um nome ao perfil: ele começa com os dados do backup, sem PIN.</div>
          <ProfileForm others={profiles} submitLabel="Criar e restaurar" onSubmit={restaurar} onCancel={cancel} />
        </>}
        {stage.kind === 'failed' && <>
          <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{stage.message}</div>
          <div className="mt-2.5 flex justify-end gap-2">
            <Button size="sm" onClick={() => void switchTo(stage.profile.id)}>Entrar no perfil</Button>
          </div>
        </>}
        {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive mt-2.5">{error}</div>}
      </DialogContent>
    </Dialog>
  )
}
