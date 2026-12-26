import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CalendarRange, ChevronLeft, ChevronRight, Percent, Sprout, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { addMonths, formatBRL, formatCents, monthOf } from '../domain/money'
import type { Month } from '../domain/types'
import { todayISO, useData } from '../state/DataProvider'
import { HBars } from '../ui/charts'
import { useViewMode } from '../ui/mode'
import { useB3Import } from './configuracoes/useB3Import'
import { buildDividend, byTicker, filterDividends, groupByMonth, KINDS, summary, yearTable, yieldOnCost, type DividendForm } from './proventos/build'
import { rfJuros } from '../domain/rendaFixa'
import { DateField } from '../ui/DateField'
import { Select } from '../ui/Select'
import { brDay as brDate, errText, monthName, plural } from '../domain/text'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/components/PageHeader'
import { HeroCard, HeroList } from '@/components/HeroCard'
import { KpiCard } from '@/components/KpiCard'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'

const ERR = 'rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
const INFO = 'rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground'
const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'
const H2 = 'text-sm font-semibold text-foreground'
const NUM = 'text-right font-mono tabular-nums'
const KIND_TONE: Record<string, string> = {
  Rendimento: 'border-primary/30 bg-primary/10 text-primary', Dividendo: 'bg-muted text-muted-foreground', JCP: 'border-s-duvida/30 bg-s-duvida/10 text-s-duvida', 'Juros RF': 'border-sav/30 bg-sav/10 text-sav',
}

const pct = (p: number) => `${(p * 100).toFixed(1).replace('.', ',')}%`
const signedPct = (p: number) => `${p >= 0 ? '+' : '−'}${pct(Math.abs(p))}`
const shortBroker = (b: string | null) => (b ? b.split(/\s+/).slice(0, 2).join(' ') : '—')
const shortProduct = (p: string) => p.split(' - ').filter((_, k, a) => a.length < 3 || k !== 1).join(' ')
const monthLabel = (m: Month) => `${monthName(m)} ${m.slice(0, 4)}`
type Period = string // '12m', 'tudo' ou um ano ('2025')
type Row = { key: string; date: string; ticker: string; kind: string; broker: string | null; source: string | null; cents: number; id: string | null }
const emptyForm = (): DividendForm => ({ ticker: '', kind: 'Dividendo', payDate: '', broker: '', amount: '' })

export function Proventos({ initialMonth = '' }: { initialMonth?: string }) {
  const { data, api, derived, reload } = useData()
  const today = todayISO()
  const thisMonth = monthOf(today)
  const all = data.dividends
  // juros de Tesouro e CDB entram como mais um tipo: só leitura, fora da Declaração IR (vêm da Movimentação da B3)
  const juros = rfJuros(data.rfMoves)
  // abre no mês mais recente com provento (o atual pode ainda não ter nenhum)
  const [month, setMonth] = useState<Month>(() => initialMonth || all.map(d => monthOf(d.payDate)).sort().at(-1) || thisMonth)
  const [ticker, setTicker] = useState('')
  const [period, setPeriod] = useState<Period>('12m')
  const simples = useViewMode() === 'simples'
  const [form, setForm] = useState<DividendForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const b3 = useB3Import()

  const save = async () => {
    if (!form) return
    try {
      await api.repo.upsertDividends([buildDividend(form)])
      await reload(); setForm(null); setFormError(null)
    } catch (e) { setFormError(e instanceof Error && !e.message.includes('SQL') ? e.message : `Não foi possível salvar: ${errText(e)}`) }
  }
  const remove = async (id: string) => {
    try { await api.repo.deleteDividend(id); await reload(); setConfirm(null); setError(null) } catch (e) { setError(`Não foi possível excluir: ${errText(e)}`) }
  }

  const totals = new Map<Month, number>()
  const count = new Map<Month, number>()
  for (const [m, c] of [...all.map(d => [monthOf(d.payDate), d.amountCents] as const), ...juros.map(j => [monthOf(j.date), j.valueCents] as const)]) {
    totals.set(m, (totals.get(m) ?? 0) + c); count.set(m, (count.get(m) ?? 0) + 1)
  }
  const first = [...totals.keys(), thisMonth].sort()[0]
  const go = (m: Month) => { setMonth(m < first ? first : m > thisMonth ? thisMonth : m); setTicker('') }
  const year = month.slice(0, 4)
  const yearMonths = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}` as Month)
  const max = Math.max(1, ...yearMonths.map(m => totals.get(m) ?? 0))
  const prev = addMonths(month, -1)

  const sm = summary(all, today)
  const yoc = yieldOnCost(sm.last12, derived.portfolio.rows)
  // dividend yield: a mesma conta sobre o valor de mercado de hoje (só quem tem cotação), FII e ação separados porque um mascara o outro
  const dyOf = (type: 'FII' | 'Ação') => yieldOnCost(sm.last12, derived.portfolio.rows.flatMap(r => (r.assetType === type && r.valueCents ? [{ ticker: r.ticker, costCents: r.valueCents }] : []))).total
  const dy = ([['FIIs', dyOf('FII')], ['ações', dyOf('Ação')]] as const).filter(([, v]) => v !== null)
  const years = yearTable(all)
  const periodList = period === '12m' ? sm.last12 : period === 'tudo' ? all : all.filter(d => d.payDate.startsWith(period))
  const ranking = byTicker(periodList)

  const divRow = (d: (typeof all)[number]): Row => ({ key: d.id, date: d.payDate, ticker: d.ticker, kind: d.kind, broker: d.broker, source: d.source, cents: d.amountCents, id: d.id })
  const monthRows: Row[] = [
    ...filterDividends(all, { ticker: '', kind: '', month }).map(divRow),
    ...juros.filter(j => monthOf(j.date) === month).map((j, i) => ({ key: `rf-${j.date}-${i}`, date: j.date, ticker: shortProduct(j.product), kind: 'Juros RF', broker: null, source: null, cents: j.valueCents, id: null })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const recebeu = totals.get(month) ?? 0, antes = totals.get(prev) ?? 0
  const pagadores = [...monthRows.reduce((m, r) => m.set(r.ticker, (m.get(r.ticker) ?? 0) + r.cents), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const tickerGroups = ticker ? groupByMonth(filterDividends(all, { ticker, kind: '', month: '' })) : []
  const removing = confirm ? all.find(d => d.id === confirm) : undefined

  const line = (r: Row) => (
    <TableRow key={r.key}>
      <TableCell className="w-14 text-muted-foreground">{brDate(r.date)}</TableCell>
      <TableCell className="max-w-48 truncate font-medium">{r.id && !ticker
        ? <Button variant="link" size="xs" className="h-auto p-0 font-medium text-foreground" title={`Ver todos os pagamentos de ${r.ticker}`} onClick={() => setTicker(r.ticker)}>{r.ticker}</Button>
        : r.ticker}</TableCell>
      <TableCell className="text-muted-foreground max-sm:hidden">{shortBroker(r.broker)}{r.source && r.source !== 'b3' && <> <Badge variant="secondary">{r.source}</Badge></>}</TableCell>
      <TableCell className="text-right"><Badge variant="outline" className={KIND_TONE[r.kind]}>{r.kind}</Badge></TableCell>
      <TableCell className={cn(NUM, 'text-pos')}>+{formatCents(r.cents)}</TableCell>
      <TableCell className="w-10 text-right">{r.id && <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Excluir ${r.ticker} de ${brDate(r.date)}`} title="Excluir" onClick={() => setConfirm(r.id)}><Trash2 aria-hidden /></Button>}</TableCell>
    </TableRow>
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Proventos" subtitle="dividendos, JCP e rendimentos que caíram na corretora" className="mb-0"
        actions={<>{b3.button('Importar da B3')}<Button size="sm" onClick={() => { setForm(emptyForm()); setFormError(null) }}>+ Provento</Button></>} />
      {error && <div role="alert" className={ERR}>{error}</div>}
      {b3.panel}
      <Dialog open={form !== null} onOpenChange={o => { if (!o) setForm(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Novo provento</DialogTitle></DialogHeader>
          {form && (
            <div className="grid grid-cols-2 gap-3">
              <Label className={FIELD}>Ativo<Input autoFocus value={form.ticker} onChange={e => setForm({ ...form, ticker: e.target.value.toUpperCase() })} /></Label>
              <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Tipo</span>
                <Select ariaLabel="Tipo" value={form.kind} onChange={v => setForm({ ...form, kind: v as DividendForm['kind'] })} options={KINDS.map(k => ({ value: k, label: k }))} /></div>
              <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Data do pagamento</span><DateField ariaLabel="Data do pagamento" value={form.payDate} onChange={v => setForm({ ...form, payDate: v })} /></div>
              <Label className={FIELD}>Valor<Input inputMode="decimal" placeholder="0,00" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} onKeyDown={e => e.key === 'Enter' && void save()} /></Label>
              <Label className={cn(FIELD, 'col-span-2')}>Corretora (opcional)<Input value={form.broker} onChange={e => setForm({ ...form, broker: e.target.value })} /></Label>
            </div>
          )}
          {formError && <div role="alert" className={ERR}>{formError}</div>}
          <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button><Button onClick={() => void save()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {all.length === 0 && juros.length === 0 ? <div className={INFO}>Nenhum provento ainda. Lance um provento ou importe os Proventos Recebidos da B3.</div> : (<>
        <HeroCard label={`Em ${monthName(month).toLowerCase()}${year !== thisMonth.slice(0, 4) ? ` de ${year}` : ''} você recebeu`} value={<Money cents={recebeu} />}
          side={<HeroList title="Quem mais pagou" items={pagadores.map(([name, c]) => ({ key: name, name, value: <Money cents={c} /> }))} />}>
          {recebeu > 0 && <>{plural(count.get(month) ?? 0, 'pagamento', 'pagamentos')}{month === thisMonth && ' até hoje'}. </>}
          {antes > 0 && (recebeu >= antes ? <><b className="text-pos">{formatBRL(recebeu - antes)} a mais</b> que {monthName(prev).toLowerCase()}.</>
            : month === thisMonth ? <>Em {monthName(prev).toLowerCase()} foram <b className="text-foreground">{formatBRL(antes)}</b>.</>
            : <><b className="text-destructive">{formatBRL(antes - recebeu)} a menos</b> que {monthName(prev).toLowerCase()}.</>)}
        </HeroCard>
        <div className="grid grid-cols-2 items-stretch gap-4 lg:grid-cols-3">
          <KpiCard about="proventos" icon={<CalendarRange />} className="col-span-2 lg:col-span-1" label="Últimos 12 meses" value={<Money cents={sm.last12Cents} />} sub={`${formatBRL(sm.avg12Cents)} por mês`} />
          <KpiCard about="mercado" icon={<Percent />} label="Dividend yield" sub="12 meses, sobre o valor de hoje"
            value={dy.length ? <span className="flex flex-wrap items-baseline gap-x-3">{dy.map(([k, v]) => <span key={k}>{pct(v!)}<span className="ml-1 text-xs font-normal text-muted-foreground">{k}</span></span>)}</span> : '—'} />
          <KpiCard about="rendimento" icon={<Sprout />} label="Rende sobre o custo" value={yoc.total === null ? '—' : pct(yoc.total)} sub="por ano, sobre o que você pagou na carteira atual" />
        </div>

        <Card className="gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <h2 className={cn(H2, 'mr-2')}>Por mês</h2>
              <Button variant="ghost" size="icon-sm" aria-label="Ano anterior" disabled={year <= first.slice(0, 4)} onClick={() => go(addMonths(month, -12))}><ChevronLeft aria-hidden /></Button>
              <span className="min-w-10 text-center font-mono text-sm tabular-nums" aria-live="polite">{year}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Próximo ano" disabled={year >= thisMonth.slice(0, 4)} onClick={() => go(addMonths(month, 12))}><ChevronRight aria-hidden /></Button>
            </div>
            <span className="text-xs text-muted-foreground max-sm:hidden">clique num mês pra ver os pagamentos</span>
          </div>
          <ToggleGroup type="multiple" value={[month]} rovingFocus={false} spacing={1} className="flex h-44 w-full items-end gap-1 sm:gap-3" aria-label={`Proventos por mês em ${year}`}>
            {yearMonths.map(m => {
              const v = totals.get(m) ?? 0, on = m === month, out = m > thisMonth || m < first
              return (
                <ToggleGroupItem key={m} value={m} disabled={out} aria-label={`${monthLabel(m)}: ${formatBRL(v)}`} title={`${monthLabel(m)}: ${formatBRL(v)}`}
                  onClick={() => go(m)}
                  className="group flex h-full min-w-0 flex-1 shrink flex-col items-center justify-end gap-1 px-0 font-normal hover:bg-transparent data-[state=on]:bg-transparent disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100">
                  <span className={cn('font-mono text-2xs tabular-nums text-foreground', !on && 'max-sm:invisible text-muted-foreground')}>{formatCents(v)}</span>
                  <span className={cn('w-full max-w-12 rounded-t-sm transition-colors', out ? 'bg-muted/50' : on ? 'bg-primary' : 'bg-primary/30 group-hover:bg-primary/50')}
                    style={{ height: `${Math.max(v ? 3 : 1, (v / max) * 100)}%` }} />
                  <span className={cn('text-2xs sm:text-2xs', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{monthName(m).slice(0, 3).toLowerCase()}</span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>
        </Card>

        <Card className="gap-2 p-4">
          {ticker ? (
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={H2}>{ticker} · todos os meses</h2>
              <Button variant="ghost" size="xs" onClick={() => setTicker('')}><X aria-hidden /> limpar</Button>
              <span className="ml-auto text-xs text-muted-foreground">{formatBRL(tickerGroups.reduce((s, g) => s + g.totalCents, 0))}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" disabled={month <= first} onClick={() => go(prev)}><ChevronLeft aria-hidden /></Button>
              <h2 className={cn(H2, 'min-w-32 text-center')} aria-live="polite">{monthLabel(month)}</h2>
              <Button variant="ghost" size="icon-sm" aria-label="Próximo mês" disabled={month >= thisMonth} onClick={() => go(addMonths(month, 1))}><ChevronRight aria-hidden /></Button>
              <span className="ml-auto text-xs text-muted-foreground">{formatBRL(totals.get(month) ?? 0)} · {plural(monthRows.length, 'pagamento', 'pagamentos')}</span>
            </div>
          )}
          {ticker ? (
            <Table><TableBody>
              {tickerGroups.map(g => [
                <TableRow key={g.month} className="bg-muted/40 font-semibold hover:bg-muted/40"><TableCell colSpan={4}>{monthLabel(g.month)}</TableCell><TableCell className={NUM}>{formatCents(g.totalCents)}</TableCell><TableCell /></TableRow>,
                ...g.items.map(d => line(divRow(d))),
              ])}
            </TableBody></Table>
          ) : monthRows.length === 0 ? <p className="py-2 text-sm text-muted-foreground">Nenhum provento em {monthLabel(month).toLowerCase()}.</p> : (
            <Table><TableBody>{monthRows.map(line)}</TableBody></Table>
          )}
        </Card>

        {!simples && <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
          <Card className="h-full min-w-0 gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={H2}>Por ativo</h2>
              <Select ariaLabel="Período" value={period} onChange={setPeriod} options={[{ value: '12m', label: 'Últimos 12 meses' }, ...years.map(y => ({ value: y.year, label: y.year })), { value: 'tudo', label: 'Tudo' }]} />
            </div>
            <p className="text-xs text-muted-foreground">clique num ativo pra ver os pagamentos dele · % = rendimento sobre o custo em 12 meses</p>
            <HBars ariaLabel="Proventos por ativo" format={formatCents}
              rows={ranking.slice(0, 10).map(t => ({
                label: yoc.byTicker.has(t.ticker) ? `${t.ticker} · ${pct(yoc.byTicker.get(t.ticker)!)}` : t.ticker,
                cents: t.totalCents, selected: ticker === t.ticker, onClick: () => setTicker(ticker === t.ticker ? '' : t.ticker),
              }))} />
            {ranking.length > 10 && <p className="text-xs text-muted-foreground">+ {ranking.length - 10} ativos com {formatBRL(ranking.slice(10).reduce((s, t) => s + t.totalCents, 0))}</p>}
          </Card>
          <Card className="h-full min-w-0 gap-2 p-4">
            <h2 className={H2}>Por ano</h2>
            <Table>
              <TableBody>
                {years.map(y => (
                  <TableRow key={y.year}>
                    <TableCell>{y.year}{y.year === sm.year && <span className="text-muted-foreground"> até hoje</span>}</TableCell>
                    <TableCell className={NUM}>{formatCents(y.totalCents)}</TableCell>
                    <TableCell className={cn(NUM, y.growth === null || y.year === sm.year ? 'text-muted-foreground' : y.growth >= 0 ? 'text-pos' : 'text-destructive')}>{y.growth === null || y.year === sm.year ? '—' : signedPct(y.growth)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {sm.ytdPrevCents > 0 && <p className="text-xs text-muted-foreground">{sm.year} até hoje: {signedPct(sm.ytdCents / sm.ytdPrevCents - 1)} sobre {Number(sm.year) - 1} no mesmo período</p>}
          </Card>
        </div>}
        {all.some(d => d.source === 'planilha') && <p className="text-xs text-muted-foreground">Da planilha antiga só vem o total do mês (dia 01). Ao importar o extrato da B3, ele substitui o valor da planilha naquele mês e ticker.</p>}
      </>)}


      <AlertDialog open={confirm !== null} onOpenChange={o => { if (!o) setConfirm(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir provento?</AlertDialogTitle>
            <AlertDialogDescription>{removing ? `${removing.ticker} · ${removing.kind} · ${brDate(removing.payDate)} · ${formatBRL(removing.amountCents)}` : ''}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={e => { e.preventDefault(); if (confirm) void remove(confirm) }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
