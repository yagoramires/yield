import { useMemo, useState } from 'react'
import type { Note } from '../../db/repo'
import { formatCents } from '../../domain/money'
import type { Side } from '../../domain/types'
import { ASSET_TYPES, buildNote, emptyItem, FEE_FIELDS, noteNet, type Built, type ItemRow, type NoteForm as Form } from './build'
import { DateField } from '../../ui/DateField'
import { Select } from '../../ui/Select'
import { errText } from '../../domain/text'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'
const NUM = 'text-right font-mono tabular-nums'

interface Props {
  mode: 'manual' | 'sem_nota'
  editing: Note | null
  initial: Form
  onSave(built: Built, editing: Note | null): Promise<string | null> // devolve a mensagem de erro, se houver
  onCancel(): void
}

export function NoteForm({ mode, editing, initial, onSave, onCancel }: Props) {
  const semNota = mode === 'sem_nota'
  const [f, setF] = useState<Form>(initial)
  const [error, setError] = useState<string | null>(null)
  const [focus, setFocus] = useState<number | null>(null) // linha cujo ticker recebe o foco ao nascer
  const keep = editing ? { number: editing.number, source: editing.source, sourceKey: editing.sourceKey } : undefined

  // Prévia ao vivo (taxa rateada e líquido); some enquanto o formulário estiver inválido.
  const preview = useMemo(() => { try { return buildNote(f, mode, keep) } catch { return null } }, [f, mode, editing])

  const setItem = (i: number, p: Partial<ItemRow>) => setF({ ...f, items: f.items.map((r, n) => (n === i ? { ...r, ...p } : r)) })
  const addItem = () => { setFocus(f.items.length); setF({ ...f, items: [...f.items, emptyItem()] }) }
  const onEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !semNota) { e.preventDefault(); addItem() } }

  const submit = async () => {
    let built: Built
    try { built = buildNote(f, mode, keep) } catch (e) { return setError(errText(e)) }
    setError(await onSave(built, editing))
  }

  const title = semNota ? 'Operação sem nota' : editing ? `Nota ${editing.number} · ${editing.broker}` : 'Nova nota'
  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">{title}</h2>{editing && <span className="text-xs text-muted-foreground">editar = apagar e salvar de novo; o histórico é recalculado</span>}</div>
      <div className="flex flex-wrap items-end gap-3">
        {!semNota && <Label className={FIELD}>Nº da nota<Input className="h-8 w-28" autoFocus value={f.number} onChange={e => setF({ ...f, number: e.target.value })} /></Label>}
        <Label className={FIELD}>Corretora<Input className="h-8 w-36" value={f.broker} onChange={e => setF({ ...f, broker: e.target.value })} /></Label>
        <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">{semNota ? 'Data' : 'Pregão'}</span><DateField ariaLabel={semNota ? 'Data' : 'Pregão'} value={f.tradeDate} onChange={v => setF({ ...f, tradeDate: v })} /></div>
        {!semNota && <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Liquidação</span><DateField ariaLabel="Liquidação" value={f.settleDate} onChange={v => setF({ ...f, settleDate: v })} /></div>}
        {semNota && <Label className={FIELD}>Motivo<Input className="h-8 w-44" autoFocus placeholder="IPO, subscrição…" value={f.label} onChange={e => setF({ ...f, label: e.target.value })} /></Label>}
      </div>
      <div className="overflow-hidden rounded-md border" role="region" aria-label="Tabela com rolagem horizontal" tabIndex={0}>
        <Table className="min-w-[620px]">
          <TableHeader><TableRow><TableHead>C/V</TableHead><TableHead>Tipo</TableHead><TableHead>Ticker</TableHead><TableHead className="text-right">Qtd</TableHead><TableHead className="text-right">Preço</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Taxa rateada</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {f.items.map((r, i) => {
              const total = /^\d+$/.test(r.qty.trim()) && /^[\d.]+(,\d{1,2})?$/.test(r.price.trim()) ? Number(r.qty) * Math.round(Number(r.price.replace(/\./g, '').replace(',', '.')) * 100) : null
              return (
                <TableRow key={i}>
                  <TableCell><Select small ariaLabel="Compra ou venda" disabled={semNota} value={r.side} onChange={v => setItem(i, { side: v as Side })} options={[{ value: 'C', label: 'C' }, { value: 'V', label: 'V' }]} /></TableCell>
                  <TableCell><Select small ariaLabel="Tipo do ativo" value={r.assetType} onChange={v => setItem(i, { assetType: v as ItemRow['assetType'] })} options={ASSET_TYPES.map(t => ({ value: t, label: t }))} /></TableCell>
                  <TableCell><Input className="h-8 w-24" aria-label="Ticker" autoFocus={focus === i} value={r.ticker} onChange={e => setItem(i, { ticker: e.target.value.toUpperCase() })} onKeyDown={onEnter} /></TableCell>
                  <TableCell className="text-right"><Input className="ml-auto h-8 w-20 text-right" aria-label="Quantidade" inputMode="numeric" value={r.qty} onChange={e => setItem(i, { qty: e.target.value })} onKeyDown={onEnter} /></TableCell>
                  <TableCell className="text-right"><Input className="ml-auto h-8 w-24 text-right" aria-label="Preço" inputMode="decimal" placeholder="0,00" value={r.price} onChange={e => setItem(i, { price: e.target.value })} onKeyDown={onEnter} /></TableCell>
                  <TableCell className={NUM}>{total === null ? '—' : formatCents(total)}</TableCell>
                  <TableCell className={cn(NUM, 'text-muted-foreground')}>{preview ? formatCents(preview.trades[i].feesCents) : '—'}</TableCell>
                  <TableCell className="text-right">{!semNota && f.items.length > 1 && <Button variant="ghost" size="xs" className="text-destructive" tabIndex={-1} onClick={() => setF({ ...f, items: f.items.filter((_, n) => n !== i) })}>remover</Button>}</TableCell>
                </TableRow>
              )
            })}
            {!semNota && <TableRow className="hover:bg-transparent"><TableCell colSpan={8}><Button variant="ghost" size="xs" className="text-muted-foreground" onClick={addItem}>+ adicionar item</Button> <span className="text-xs text-muted-foreground">(Enter em qualquer campo também adiciona)</span></TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {!semNota && (
        <>
          <h3 className="text-sm font-semibold text-foreground">Taxas da nota <span className="text-xs font-normal text-muted-foreground">· rateadas pelo valor de cada item{editing && ' · as taxas da nota original aparecem somadas em Outros'}</span></h3>
          <div className="flex flex-wrap items-end gap-3">
            {FEE_FIELDS.map(([k, name]) => (
              <Label key={k} className={FIELD}>{name}<Input className="h-8 w-24" inputMode="decimal" placeholder="0,00" value={f.fees[k]} onChange={e => setF({ ...f, fees: { ...f.fees, [k]: e.target.value } })} /></Label>
            ))}
          </div>
        </>
      )}
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{preview && <>Líquido: <b className={cn('font-mono tabular-nums', noteNet(preview.trades) < 0 ? 'text-destructive' : 'text-pos')}>{formatCents(noteNet(preview.trades))}</b>{!semNota && ` para ${preview.note.settleDate.split('-').reverse().join('/')}`}</>}</span>
        <div className="flex gap-2"><Button size="sm" variant="outline" onClick={onCancel}>Cancelar</Button><Button size="sm" onClick={() => void submit()}>Salvar</Button></div>
      </div>
    </Card>
  )
}
