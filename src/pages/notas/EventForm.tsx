import { useState } from 'react'
import { buildEvent, emptyEvent, type EventForm as Form } from './build'
import type { NewCorporateEvent } from '../../domain/types'
import { DateField } from '../../ui/DateField'
import { Select } from '../../ui/Select'
import { errText } from '../../domain/text'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'

export const EVENT_LABEL: Record<NewCorporateEvent['kind'], string> = { bonificacao: 'Bonificação', desdobramento: 'Desdobramento', grupamento: 'Grupamento', mudanca_ticker: 'Mudança de ticker' }

export function EventForm({ onSave, onCancel }: { onSave(e: NewCorporateEvent): Promise<string | null>; onCancel(): void }) {
  const [f, setF] = useState<Form>(emptyEvent())
  const [error, setError] = useState<string | null>(null)
  const submit = async () => {
    let ev: NewCorporateEvent
    try { ev = buildEvent(f) } catch (e) { return setError(errText(e)) }
    setError(await onSave(ev))
  }
  return (
    <Card className="gap-3 p-4">
      <h2 className="text-sm font-semibold text-foreground">Novo evento corporativo</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Evento</span>
          <Select ariaLabel="Evento" value={f.kind} onChange={v => setF({ ...f, kind: v as Form['kind'], qty: '', totalCost: '' })} options={Object.entries(EVENT_LABEL).map(([k, v]) => ({ value: k, label: v }))} /></div>
        <Label className={FIELD}>Ativo<Input className="h-8 w-24" autoFocus value={f.ticker} onChange={e => setF({ ...f, ticker: e.target.value.toUpperCase() })} /></Label>
        <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Data</span><DateField ariaLabel="Data do evento" value={f.date} onChange={v => setF({ ...f, date: v })} /></div>
        {f.kind === 'mudanca_ticker' ? (
          <>
            <Label className={FIELD}>Novo ticker<Input className="h-8 w-24" value={f.newTicker} onChange={e => setF({ ...f, newTicker: e.target.value.toUpperCase() })} /></Label>
            <Label className={FIELD}>Quantidade recebida na conversão<Input className="h-8" inputMode="numeric" placeholder="Só para conversão" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></Label>
            <Label className={FIELD}>Custo total recebido (R$)<Input className="h-8" inputMode="decimal" placeholder="Só para conversão" value={f.totalCost ?? ''} onChange={e => setF({ ...f, totalCost: e.target.value })} /></Label>
          </>
        ) : (
          <Label className={FIELD}>{f.kind === 'grupamento' ? 'Qtd a menos' : 'Qtd a mais'}<Input className="h-8 w-24" inputMode="numeric" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></Label>
        )}
        {f.kind === 'bonificacao' && <Label className={FIELD}>Custo unitário (opcional)<Input className="h-8 w-24" inputMode="decimal" placeholder="0,00" value={f.unitCost} onChange={e => setF({ ...f, unitCost: e.target.value })} /></Label>}
      </div>
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onCancel}>Cancelar</Button><Button size="sm" onClick={() => void submit()}>Salvar</Button></div>
    </Card>
  )
}
