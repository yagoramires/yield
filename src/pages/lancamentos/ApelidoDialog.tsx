import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'

/** De quem é o apelido: as descrições normalizadas do extrato, o nome que ele traz e o apelido de hoje. */
export interface Alvo { norms: string[]; original: string; alias: string }

export function ApelidoDialog({ alvo, onClose }: { alvo: Alvo; onClose(): void }) {
  const { api, reload } = useData()
  const [name, setName] = useState(alvo.alias)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (alias: string) => {
    setBusy(true)
    try { await api.gastosRepo.saveAlias(alvo.norms, alias); await reload(); onClose() } catch (e) { setError(`Não foi possível salvar o apelido: ${errText(e)}`); setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Dar um apelido</DialogTitle>
          <DialogDescription>No extrato: {alvo.original}. O apelido aparece no app todo, neste e nos outros meses.</DialogDescription>
        </DialogHeader>
        <Input autoFocus aria-label="Apelido" placeholder={alvo.original} maxLength={60} value={name} disabled={busy} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !busy) void save(name) }} />
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          {alvo.alias && <Button variant="outline" disabled={busy} onClick={() => void save('')}>Usar o nome do extrato</Button>}
          <Button disabled={busy || name.trim() === alvo.alias} onClick={() => void save(name)}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
