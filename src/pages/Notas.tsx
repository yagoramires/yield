import { useRef, useState, type ReactNode } from 'react'
import { ExternalLink, Inbox, Pencil, Plus, Trash2, Upload } from 'lucide-react'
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
import { useViewMode } from '../ui/mode'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

const ERR = 'rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
const NUM = 'shrink-0 text-right font-mono text-sm tabular-nums'
const ROW = 'flex items-center gap-3 border-b py-2 last:border-0'

type Panel = { t: 'nota'; mode: 'manual' | 'sem_nota'; editing: Note | null; initial: Form } | { t: 'pdf'; files: File[]; key: number } | { t: 'evento' } | null
const ORIGIN: Record<Note['source'], string> = { pdf: 'PDF', manual: 'manual', planilha: 'planilha', sem_nota: 'sem nota' }
const FILTROS: [Filtro, string][] = [['tudo', 'Tudo'], ['compras', 'Compras'], ['vendas', 'Vendas'], ['eventos', 'Eventos']]
const sign = (c: number) => (c > 0 ? '+' : c < 0 ? '−' : '') + formatCents(Math.abs(c))
const dayMonth = (iso: string) => brDate(iso).slice(0, 5)
const monthName = (m: string) => { const n = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15)).toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' }); return `${n[0].toUpperCase()}${n.slice(1)} ${m.slice(0, 4)}` }
const eventQty = (e: CorporateEvent) => (e.kind === 'mudanca_ticker'
  ? `→ ${e.newTicker}${e.conversion ? ` · ${e.conversion.qty.toLocaleString('pt-BR')}` : ''}`
  : `${e.qtyDelta > 0 ? '+' : ''}${e.qtyDelta.toLocaleString('pt-BR')}`)
const eventTitle = (e: CorporateEvent) => `${e.kind === 'mudanca_ticker' && e.conversion ? 'Conversão' : EVENT_LABEL[e.kind]} · ${e.ticker} ${eventQty(e)}`

/** Linha da lista: data, título e detalhe truncados, e o que vai à direita (valor, ações). */
function Row({ date, title, detail, children }: { date?: string; title: ReactNode; detail: ReactNode; children?: ReactNode }) {
  return (
    <div className={ROW}>
      {date && <span className="w-10 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{date}</span>}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{title}</span><span className="block truncate text-xs text-muted-foreground">{detail}</span></span>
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
    <span className="flex shrink-0 items-center">
      {onEdit && <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Editar" onClick={onEdit}><Pencil aria-hidden /></Button>}
      <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Excluir" onClick={() => setConfirm({ label, onDelete })}><Trash2 aria-hidden /></Button>
    </span>
  )
  const costInput = (id: string) => costFor?.id === id && (
    <span className="flex shrink-0 items-center gap-1.5">
      <Input className="h-7 w-20" autoFocus aria-label="Custo unitário" placeholder="0,00" value={costFor.text} onChange={ev => setCostFor({ id, text: ev.target.value })} onKeyDown={ev => ev.key === 'Enter' && void saveCost()} />
      <Button size="xs" onClick={() => void saveCost()}>Salvar</Button><Button size="xs" variant="ghost" onClick={() => setCostFor(null)}>Cancelar</Button>
    </span>
  )

  return (
    <div className="flex flex-col lg:h-full">
      <PageHeader title="Notas" subtitle="notas de corretagem e eventos da B3"
        actions={<>
          <Button size="sm" variant="outline" asChild><a href="https://www.investidor.b3.com.br/" target="_blank" rel="noreferrer"><ExternalLink aria-hidden />Entrar na B3</a></Button>
          <Button size="sm" variant="outline" onClick={() => open('manual')}><Plus aria-hidden />Nota à mão</Button>
        </>} />
      {error && <div role="alert" className={cn(ERR, 'mb-4')}>{error}</div>}
      {brokerDups.length > 0 && <div role="alert" className={cn(ERR, 'mb-4')}>
        {brokerDups.length === 1 ? 'Uma nota aparece' : `${brokerDups.length} notas aparecem`} duas vezes, com o nome da corretora por extenso e abreviado e operações diferentes
        ({brokerDups.map(n => `nº ${n.number} de ${brDate(n.tradeDate)}`).join(', ')}). Confira e exclua a que estiver errada para as operações não contarem duas vezes.
      </div>}

      {/* esquerda: importar + pra resolver; direita: linha do tempo. Altura da tela, cada lado rola sozinho */}
      <div className="grid items-stretch gap-4 lg:min-h-96 lg:flex-1 lg:grid-cols-2 lg:grid-rows-1">
        <div className="flex h-full min-w-0 flex-col gap-4">
          <Card className="shrink-0">
            <CardHeader><CardTitle className="text-sm">Importar</CardTitle><CardDescription className="text-xs">nota de corretagem em PDF, padrão SINACOR</CardDescription></CardHeader>
            <CardContent>
              <div className={cn('flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-6 text-center transition-colors', dragging && 'border-primary bg-primary/5')}
                onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); importPdf([...e.dataTransfer.files]) }}>
                <Upload className="size-5 text-muted-foreground" aria-hidden />
                <b className="text-sm font-semibold text-foreground">Solte o PDF da nota</b>
                <span className="text-xs text-muted-foreground">qualquer corretora · várias de uma vez</span>
                <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>Escolher arquivo</Button>
                <Input ref={fileInput} type="file" accept="application/pdf" multiple className="hidden" aria-label="Notas em PDF" onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; importPdf(fs) }} />
                <span className="text-xs text-muted-foreground">Sem PDF?{' '}
                  <Button variant="link" size="xs" className="h-auto px-0" onClick={() => open('manual')}>Nota à mão</Button>{!simples && <> ·{' '}
                  <Button variant="link" size="xs" className="h-auto px-0" onClick={() => open('sem_nota')}>Operação sem nota</Button> ·{' '}
                  <Button variant="link" size="xs" className="h-auto px-0" onClick={() => setPanel({ t: 'evento' })}>Evento</Button></>}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="min-h-0 flex-1">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">Pra resolver {pend.length > 0 && <Badge variant="outline" className="text-2xs text-s-duvida">{pend.length}</Badge>}</CardTitle>
              <CardDescription className="text-xs">notas sem preço e eventos sem custo</CardDescription>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col">
              {pend.length === 0 ? <p className="text-sm text-muted-foreground">Nada pra resolver.</p> : (
                <ScrollArea className="min-h-0 flex-1">
                  {pend.map(p => p.kind === 'nota' ? (
                    <Row key={`n:${p.note.id}`} title={`Nota ${p.note.number} · ${p.note.broker}`} detail={`${brDate(p.note.tradeDate)} · sem preço: ${p.tickers.join(', ')}`}>
                      <Button size="sm" variant="secondary" className="shrink-0" onClick={() => edit(p.note)}>Corrigir</Button>
                    </Row>
                  ) : (
                    <Row key={`e:${p.event.id}`} title={eventTitle(p.event)} detail={`${brDate(p.event.date)} · falta o custo por cota`}>
                      {costInput(p.event.id) || <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setCostFor({ id: p.event.id, text: '' })}><Inbox aria-hidden />Informar custo</Button>}
                    </Row>
                  ))}
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-full min-w-0">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm">Linha do tempo</CardTitle>
            {!simples && <ToggleGroup type="multiple" variant="outline" size="sm" aria-label="Filtrar a linha do tempo" value={[filtro]} onValueChange={v => { const n = v.find(k => k !== filtro); if (n) setFiltro(n as Filtro) }}>
              {FILTROS.map(([k, label]) => <ToggleGroupItem key={k} value={k} className="text-xs">{label}</ToggleGroupItem>)}
            </ToggleGroup>}
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col">
            {months.length === 0 ? <p className="text-sm text-muted-foreground">{filtro === 'tudo' ? 'Nenhuma nota ainda. Solte o PDF da nota, lance uma nota à mão ou importe a Negociação da B3 em Configurações.' : 'Nada neste filtro.'}</p> : (
              <ScrollArea className="min-h-0 flex-1">
                {months.map(m => (
                  <section key={m.month} className="mb-4 last:mb-0">
                    <div className="flex items-baseline justify-between gap-2 border-b pb-1">
                      <h3 className="truncate text-sm font-semibold text-foreground">{monthName(m.month)}</h3>
                      <span className="truncate font-mono text-xs text-muted-foreground tabular-nums">{[m.boughtCents && `comprou ${formatCents(m.boughtCents)}`, m.soldCents && `vendeu ${formatCents(m.soldCents)}`].filter(Boolean).join(' · ')}</span>
                    </div>
                    {m.items.map(it => {
                      if (it.kind === 'evento') {
                        const e = it.event
                        const semCusto = e.kind === 'bonificacao' && e.unitCostCents === null
                        const detail = e.kind === 'mudanca_ticker' && e.conversion ? `custo total ${formatCents(e.conversion.costCents)}` : e.kind === 'bonificacao' ? (semCusto ? 'sem custo' : `custo ${formatCents(e.unitCostCents ?? 0)}`) : 'evento corporativo'
                        return (
                          <Row key={`e:${e.id}`} date={dayMonth(e.date)} title={eventTitle(e)} detail={<span className={cn(semCusto && 'text-s-duvida')}>{detail}</span>}>
                            {actions('Excluir o evento e recalcular tudo?', null, () => api.repo.deleteEvent(e.id))}
                          </Row>
                        )
                      }
                      const n = it.note
                      const net = noteNet(it.trades)
                      return (
                        <Row key={`n:${n.id}`} date={dayMonth(n.tradeDate)}
                          title={it.trades.map(t => `${t.side === 'C' ? 'Compra' : 'Venda'} ${t.qty.toLocaleString('pt-BR')} ${t.ticker}`).join(' · ') || 'Nota sem itens'}
                          detail={`${n.broker} · ${n.source === 'sem_nota' ? (n.label ?? 'sem nota') : `nota ${n.number}`} · ${ORIGIN[n.source]}`}>
                          <span className={cn(NUM, net > 0 ? 'text-pos' : 'text-foreground')}>{sign(net)}</span>
                          {actions(`Excluir a nota ${n.number} e recalcular tudo?`, () => edit(n), () => api.repo.deleteNote(n.id))}
                        </Row>
                      )
                    })}
                  </section>
                ))}
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>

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
    </div>
  )
}
