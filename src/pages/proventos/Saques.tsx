import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Saque } from '../../domain/reinvestimento'
import { errText } from '../../domain/text'
import { todayISO, useData } from '../../state/DataProvider'
import { DateField } from '../../ui/DateField'
import { parseMoney } from '../notas/build'

const br = (iso: string) => iso.split('-').reverse().join('/')

/** Proventos que a pessoa tirou para gastar: saem da caixinha e não pagam as próximas compras. */
export function Saques() {
  const { api, data, reload } = useData()
  const saques = data.saques ?? [] // servidor de uma versão anterior não manda o campo
  const [form, setForm] = useState({ valor: '', date: todayISO() })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (next: Saque[]) => {
    setBusy(true)
    try { await api.repo.saveSaques(next); await reload(); setError(null); return true } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`); return false } finally { setBusy(false) }
  }
  const add = async (ev: FormEvent) => {
    ev.preventDefault()
    let amountCents: number
    try {
      amountCents = parseMoney(form.valor, 'Valor')
      if (!form.date) throw new Error('Data: informe o dia do saque.')
      if (form.date > todayISO()) throw new Error('Data: o saque não pode ser no futuro.')
    } catch (e) { setError(errText(e)); return }
    if (await save([...saques, { id: crypto.randomUUID(), date: form.date, amountCents }])) setForm({ valor: '', date: todayISO() })
  }

  return (
    <Dialog onOpenChange={() => setError(null)}>
      <DialogTrigger asChild><Button variant="outline" size="sm" className="max-sm:ml-11">Registrar saque{saques.length > 0 && ` (${saques.length})`}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Saques de proventos</DialogTitle>
          <DialogDescription>O que você tirou para gastar não conta como reinvestido. Mês sem saque não precisa de registro.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-wrap items-end gap-3" onSubmit={ev => void add(ev)}>
          <div className="grid min-w-28 flex-1 gap-1.5"><Label htmlFor="saque-valor" className="text-xs font-normal text-muted-foreground">Valor (R$)</Label>
            <Input id="saque-valor" inputMode="decimal" placeholder="100,00" value={form.valor} onChange={e => setForm({ ...form, valor: e.target.value })} /></div>
          <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Data do saque</span><DateField ariaLabel="Data do saque" value={form.date} onChange={date => setForm(f => ({ ...f, date }))} /></div>
          <Button type="submit" disabled={busy}>Registrar</Button>
        </form>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        {saques.length > 0 && (
          <div className="flex max-h-60 flex-col divide-y overflow-y-auto">
            {[...saques].sort((a, b) => b.date.localeCompare(a.date)).map(s => (
              <div key={s.id} className="flex items-center gap-3 py-1 text-sm">
                <span className="flex-1 text-muted-foreground">{br(s.date)}</span>
                <Money cents={s.amountCents} />
                <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={`Apagar saque de ${br(s.date)}`} onClick={() => void save(saques.filter(x => x.id !== s.id))}><Trash2 /></Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
