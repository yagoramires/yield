import { invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'
import { useState } from 'react'
import { backupPasswordError } from './build'
import { errText } from '../../domain/text'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Senha e destino do backup; o Rust exporta, criptografa e grava, sem o banco passar pelo webview. `onBusy`: a tela desabilita Exportar e Importar enquanto salva. */
export function BackupExport({ onDone, onCancel, onBusy }: { onDone(message: string): void; onCancel(): void; onBusy(busy: boolean): void }) {
  const [pw, setPw] = useState({ password: '', confirm: '' })
  const [busy, setBusyState] = useState(false)
  const setBusy = (b: boolean) => { setBusyState(b); onBusy(b) }
  const [error, setError] = useState<string | null>(null)

  const exportar = async () => {
    const bad = backupPasswordError(pw.password, pw.confirm)
    if (bad) return setError(bad)
    setError(null)
    try {
      const to = await save({ defaultPath: `yield-backup-${today()}.yield`, filters: [{ name: 'Backup do Yield', extensions: ['yield'] }] })
      if (!to) return
      setBusy(true)
      await invoke('backup_export', { to, password: pw.password })
      onDone(`Backup com senha salvo em ${to}.`)
    } catch (e) { setError(`Não foi possível exportar o backup: ${errText(e)}`) }
    setBusy(false)
  }

  return (
    <div className="mt-2.5 rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
      Escolha uma senha para o backup. <b className="text-foreground">Sem ela não dá para abrir o arquivo</b>: nem o Yield consegue recuperar.
      <div className="mt-2 flex flex-wrap gap-2">
        <Input className="h-8 w-48" type="password" autoComplete="new-password" placeholder="senha" aria-label="Senha do backup" value={pw.password} onChange={e => setPw({ ...pw, password: e.target.value })} />
        <Input className="h-8 w-48" type="password" autoComplete="new-password" placeholder="repita a senha" aria-label="Repita a senha" value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })}
          onKeyDown={e => { if (e.key === 'Enter') void exportar() }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button>
        <Button size="sm" disabled={busy} onClick={() => void exportar()}>{busy ? 'Salvando…' : 'Escolher onde salvar…'}</Button>
      </div>
      {error && <div role="alert" className="mt-2.5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
    </div>
  )
}
