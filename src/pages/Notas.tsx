import { useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Shuffle, Trash2, Upload } from 'lucide-react'
import { type Note } from '../db/repo'
import { formatCents } from '../domain/money'
import type { CorporateEvent, NewCorporateEvent } from '../domain/types'
import { normalizeBroker } from '../domain/ledger'
import { useData } from '../state/DataProvider'
import { isSemNota, DUP_MSG, emptyForm, formFromNote, noteNet, parseMoney, pendencias, timeline, type Built, type Filtro, type NoteForm as Form } from './notas/build'
import { EVENT_LABEL, EventForm } from './notas/EventForm'
import { NoteForm } from './notas/NoteForm'
import { PdfImport } from './notas/PdfImport'
import { brDate, errText } from '../domain/text'
import { Glyph } from '../ui/CategoryIcon'
import { useViewMode } from '../ui/mode'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

const ERR = 'rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive'

type Panel = { t: 'nota'; mode: 'manual' | 'sem_nota'; editing: Note | null; initial: Form } | { t: 'pdf'; files: File[]; key: number } | { t: 'evento' } | null
const ORIGIN: Record<Note['source'], string> = { pdf: 'PDF', manual: 'à mão', planilha: 'planilha', sem_nota: 'sem nota' }
const FILTROS: [Filtro, string][] = [['tudo', 'Tudo'], ['compras', 'Compras'], ['vendas', 'Vendas'], ['eventos', 'Eventos']]
const sign = (c: number) => (c > 0 ? '+' : c < 0 ? '−' : '') + formatCents(Math.abs(c))
const dayMonth = (iso: string) => brDate(iso).slice(0, 5)
const monthName = (m: string) => { const n = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15)).toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' }); return `${n[0].toUpperCase()}${n.slice(1)} ${m.slice(0, 4)}` }
const eventQty = (e: CorporateEvent) => (e.kind === 'mudanca_ticker'
  ? `→ ${e.newTicker}${e.conversion ? ` · ${e.conversion.qty.toLocaleString('pt-BR')}` : ''}`
  : `${e.qtyDelta > 0 ? '+' : ''}${e.qtyDelta.toLocaleString('pt-BR')}`)
const eventTitle = (e: CorporateEvent) => `${e.kind === 'mudanca_ticker' && e.conversion ? 'Conversão' : EVENT_LABEL[e.kind]} · ${e.ticker} ${eventQty(e)}`

/** Linha da lista: ícone, título e detalhe truncados, e o que vai à direita (valor, ações). */
function Row({ icon, title, detail, children }: { icon?: ReactNode; title: string; detail: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      {icon && <Glyph color="var(--primary)">{icon}</Glyph>}
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold sm:truncate" title={title}>{title}</span><span className="block text-xs text-muted-foreground sm:truncate">{detail}</span></span>
      {children}
    </div>
  )
}

export function Notas() {
  const { data, api, reload } = useData()
  const simples = useViewMode() === 'simples'
  const [picked, setFiltro] = useState<Filtro>('tudo')
  const filtro: Filtro = simples ? 'tudo' : picked // no simples o filtro some
  const [panel, setPanel] = useState<Panel>(null)
  const [confirm, setConfirm] = useState<{ label: string; onDelete: () => Promise<void> } | null>(null)
  const [costFor, setCostFor] = useState<{ id: string; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  // Mutação + recarga (Carteira e Imposto recalculam). Devolve a mensagem de erro, se houver.
  const run = async (fn: () => Promise<string | null | void>): Promise<string | null> => {
    try {
      const msg = await fn()
      if (msg) return msg
      await reload(); setError(null); return null
    } catch (e) { return `Não foi possível salvar: ${errText(e)}` }
  }
  const act = async (fn: () => Promise<void>) => setError(await run(fn))

  const saveBuilt = (built: Built, editing: Note | null, closePanel = true) => run(async () => {
    if (editing) await api.repo.replaceNote(editing.id, built.note, built.trades)
    else if ('skipped' in (await api.repo.saveNote(built.note, built.trades))) return DUP_MSG
    if (closePanel) setPanel(null)
  })
  const saveEv = (ev: NewCorporateEvent) => run(async () => {
    if ('skipped' in (await api.repo.saveEvent(ev))) return 'Esse evento já existe.'
    setPanel(null)
  })
  const saveCost = () => act(async () => {
    if (!costFor) return
    await api.repo.setBonificacaoCost(costFor.id, parseMoney(costFor.text, 'Custo unitário'))
    setCostFor(null)
  })

  const open = (mode: 'manual' | 'sem_nota') => setPanel({ t: 'nota', mode, editing: null, initial: emptyForm() })
  const edit = (n: Note) => setPanel({ t: 'nota', mode: isSemNota(n) ? 'sem_nota' : 'manual', editing: n, initial: formFromNote(n, data.trades.filter(t => t.noteId === n.id)) })
  const importPdf = (files: File[]) => { const pdfs = files.filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')); setError(pdfs.length ? null : 'Solte um PDF de nota de corretagem.'); if (pdfs.length) setPanel({ t: 'pdf', files: pdfs, key: Date.now() }) }

  const pend = pendencias(data.notes, data.trades, data.events)
  const months = timeline(data.notes, data.trades, data.events, filtro)
  // conflitos que renormalizeBrokers deixou: a mesma nota com a corretora por extenso e abreviada, com operações diferentes
  const brokerDups = data.notes.filter(n => normalizeBroker(n.broker) !== n.broker && data.notes.some(o => o.broker === normalizeBroker(n.broker) && o.number === n.number && o.tradeDate === n.tradeDate))

  const actions = (label: string, onEdit: (() => void) | null, onDelete: () => Promise<void>) => (
    <span className="-mr-1.5 flex shrink-0 items-center">
      {onEdit && <Button variant="ghost" size="icon-sm" className="max-sm:size-7" aria-label="Editar" onClick={onEdit}><Pencil aria-hidden /></Button>}
      <Button variant="ghost" size="icon-sm" className="max-sm:size-7" aria-label="Excluir" onClick={() => setConfirm({ label, onDelete })}><Trash2 aria-hidden /></Button>
    </span>
  )
  const costInput = (id: string) => costFor?.id === id && (
    <span className="flex shrink-0 items-center gap-1.5">
      <Input className="h-7 w-20" autoFocus aria-label="Custo unitário" placeholder="0,00" value={costFor.text} onChange={ev => setCostFor({ id, text: ev.target.value })} onKeyDown={ev => ev.key === 'Enter' && void saveCost()} />
      <Button size="xs" onClick={() => void saveCost()}>Salvar</Button><Button size="xs" variant="ghost" onClick={() => setCostFor(null)}>Cancelar</Button>
    </span>
  )

  return (
    <>
      <PageHeader title="Notas" subtitle="Notas de corretagem e operações, com o que cada uma mudou na carteira."
        actions={<Button variant="outline" asChild><a href="https://www.investidor.b3.com.br/" target="_blank" rel="noreferrer"><ExternalLink aria-hidden />Entrar na B3</a></Button>} />
      {error && <div role="alert" className={ERR}>{error}</div>}
      {brokerDups.length > 0 && <div role="alert" className={ERR}>
        {brokerDups.length === 1 ? 'Uma nota aparece' : `${brokerDups.length} notas aparecem`} duas vezes, com o nome da corretora por extenso e abreviado e operações diferentes
        ({brokerDups.map(n => `nº ${n.number} de ${brDate(n.tradeDate)}`).join(', ')}). Confira e exclua a que estiver errada para as operações não contarem duas vezes.
      </div>}

      <Card className={cn('flex-row flex-wrap items-center gap-x-3.5 gap-y-2.5 outline-1 -outline-offset-8 outline-muted-foreground/50 outline-dashed transition-colors', dragging && 'bg-primary/5 outline-primary')}
        onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); importPdf([...e.dataTransfer.files]) }}>
        <Glyph color="var(--primary)"><Upload className="size-4.5" strokeWidth={1.9} /></Glyph>
        <div className="min-w-0 flex-1 basis-44">
          <b className="text-sm font-semibold">Importar nota de corretagem</b>
          <p className="text-xs text-muted-foreground">Solte o PDF aqui. Padrão SINACOR, uma ou várias de uma vez.</p>
        </div>
        <Button onClick={() => fileInput.current?.click()}>Escolher arquivo</Button>
        <Input ref={fileInput} type="file" accept="application/pdf" multiple className="hidden" aria-label="Notas em PDF" onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; importPdf(fs) }} />
        <div className="flex w-full flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
          <span>Sem PDF?</span>
          <Button variant="ghost" size="sm" className="text-foreground" onClick={() => open('manual')}>Nota à mão</Button>
          {!simples && <Button variant="ghost" size="sm" className="text-foreground" onClick={() => open('sem_nota')}>Operação sem nota</Button>}
          {!simples && <Button variant="ghost" size="sm" className="text-foreground" onClick={() => setPanel({ t: 'evento' })}>Evento</Button>}
        </div>
      </Card>

      {pend.length > 0 && (
        <Card className="gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">Pra resolver <Badge variant="outline" className="border-transparent bg-aviso text-s-duvida">{pend.length}</Badge></h2>
            <span className="text-xs text-muted-foreground max-sm:hidden">notas sem preço e eventos sem custo</span>
          </div>
          <div className="divide-y">
            {pend.map(p => p.kind === 'nota' ? (
              <Row key={`n:${p.note.id}`} title={`Nota ${p.note.number}, ${p.note.broker}`} detail={`${brDate(p.note.tradeDate)}, sem preço: ${p.tickers.join(', ')}`}>
                <Button size="sm" variant="outline" className="shrink-0" onClick={() => edit(p.note)}>Corrigir</Button>
              </Row>
            ) : (
              <Row key={`e:${p.event.id}`} title={eventTitle(p.event)} detail={`${brDate(p.event.date)}, falta o custo por cota`}>
                {costInput(p.event.id) || <Button size="sm" variant="outline" className="shrink-0" onClick={() => setCostFor({ id: p.event.id, text: '' })}>Informar custo</Button>}
              </Row>
            ))}
          </div>
        </Card>
      )}

      {!simples && <ToggleGroup type="multiple" variant="outline" aria-label="Filtrar as notas" value={[filtro]} onValueChange={v => { const n = v.find(k => k !== filtro); if (n) setFiltro(n as Filtro) }}>
        {FILTROS.map(([k, label]) => <ToggleGroupItem key={k} value={k} className="h-7.5">{label}</ToggleGroupItem>)}
      </ToggleGroup>}

      {months.length === 0 && (
        <Card className="items-center gap-1 py-10 text-center">
          <p className="font-semibold">{filtro === 'tudo' ? 'Nenhuma nota ainda' : filtro === 'eventos' ? 'Nenhum evento registrado' : 'Nada neste filtro'}</p>
          <p className="text-sm text-muted-foreground">{filtro === 'tudo' ? 'Solte o PDF da nota, lance uma nota à mão ou importe a Negociação da B3 em Configurações.' : filtro === 'eventos' ? 'Desdobramento, grupamento e troca de código aparecem aqui.' : 'Escolha Tudo para ver o resto.'}</p>
        </Card>
      )}
      {months.map(m => (
        <Card key={m.month} className="gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="text-base font-semibold">{monthName(m.month)}</h2>
            <span className="text-xs text-muted-foreground">{[m.boughtCents && `comprou ${formatCents(m.boughtCents)}`, m.soldCents && `vendeu ${formatCents(m.soldCents)}`].filter(Boolean).join(', ')}</span>
          </div>
          <div className="divide-y">
            {m.items.map(it => {
              if (it.kind === 'evento') {
                const e = it.event
                const semCusto = e.kind === 'bonificacao' && e.unitCostCents === null
                const detail = e.kind === 'mudanca_ticker' && e.conversion ? `custo total ${formatCents(e.conversion.costCents)}` : e.kind === 'bonificacao' ? (semCusto ? 'sem custo' : `custo ${formatCents(e.unitCostCents ?? 0)}`) : 'evento corporativo'
                return (
                  <Row key={`e:${e.id}`} icon={<Shuffle className="size-4.5" strokeWidth={1.9} />} title={eventTitle(e)} detail={<>{dayMonth(e.date)}, <span className={cn(semCusto && 'text-s-duvida')}>{detail}</span></>}>
                    {actions('Excluir o evento e recalcular tudo?', null, () => api.repo.deleteEvent(e.id))}
                  </Row>
                )
              }
              const n = it.note
              const net = noteNet(it.trades)
              const Seta = net > 0 ? ArrowUp : ArrowDown
              return (
                <Row key={`n:${n.id}`} icon={<Seta className="size-4.5" strokeWidth={1.9} />}
                  title={it.trades.map(t => `${t.side === 'C' ? 'Compra' : 'Venda'} de ${t.qty.toLocaleString('pt-BR')} ${t.ticker}`).join(', ') || 'Nota sem itens'}
                  detail={`${dayMonth(n.tradeDate)}, ${n.source === 'sem_nota' ? (n.label ?? 'sem nota') : `nota ${n.number}`}, ${n.broker}, ${ORIGIN[n.source]}`}>
                  <span className={cn('shrink-0 text-right font-mono text-sm font-semibold tabular-nums', net > 0 && 'text-pos')}>{sign(net)}</span>
                  {actions(`Excluir a nota ${n.number} e recalcular tudo?`, () => edit(n), () => api.repo.deleteNote(n.id))}
                </Row>
              )
            })}
          </div>
        </Card>
      ))}

      <Sheet open={panel !== null} onOpenChange={o => { if (!o) setPanel(null) }}>
        <SheetContent className="w-full overflow-y-auto p-4 pt-12 sm:max-w-2xl" aria-describedby={undefined}
          onInteractOutside={e => e.preventDefault()} onEscapeKeyDown={e => e.preventDefault()}>
          <SheetHeader className="sr-only"><SheetTitle>{panel?.t === 'pdf' ? 'Importar nota em PDF' : panel?.t === 'evento' ? 'Evento corporativo' : 'Nota'}</SheetTitle></SheetHeader>
          {panel?.t === 'nota' && <NoteForm key={panel.editing?.id ?? panel.mode} mode={panel.mode} editing={panel.editing} initial={panel.initial} onSave={saveBuilt} onCancel={() => setPanel(null)} />}
          {panel?.t === 'pdf' && <PdfImport key={panel.key} api={api} notes={data.notes} files={panel.files} onSave={b => saveBuilt(b, null, false)} onClose={() => setPanel(null)} />}
          {panel?.t === 'evento' && <EventForm onSave={saveEv} onCancel={() => setPanel(null)} />}
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm !== null} onOpenChange={o => { if (!o) setConfirm(null) }}>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.label}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={e => { e.preventDefault(); const c = confirm; if (c) void act(async () => { await c.onDelete(); setConfirm(null) }) }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
