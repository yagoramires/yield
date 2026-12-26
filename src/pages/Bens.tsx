import { Building2, HandCoins, Landmark } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Possession, PossessionKind } from '../domain/records'
import { costsOf, debtOf, installmentOf, irSituacao, isFinanced, KIND, lastInstallment, patrimonio, upcoming, valueOf } from '../domain/bens'
import { monthOf } from '../domain/money'
import { todayISO, useData } from '../state/DataProvider'
import { IconGlyph } from '../ui/CategoryIcon'
import { DateField } from '../ui/DateField'
import { useHideValues } from '../ui/HideValues'
import { TINT } from '../ui/palette'
import { Select } from '../ui/Select'
import { changeKind, newBemForm, toBemForm, validateBem, type BemForm } from './bens/build'
import { liveAccounts } from './orcamento/SaldoContas'
import { errText } from '../domain/text'
import { brDate } from '../domain/text'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { KpiCard } from '@/components/KpiCard'
import { PageHeader } from '@/components/PageHeader'
import { useViewMode } from '../ui/mode'

const COLOR: Record<PossessionKind, string> = { apartamento: TINT.areia, casa: TINT.areia, terreno: TINT.verde, imovel: TINT.areia, veiculo: TINT.azul, outro: TINT.violeta }
const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'
const MUTED = 'text-xs text-muted-foreground'
const mmYYYY = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`

export function Bens({ onOpenCategorias }: { onOpenCategorias(): void }) {
  const { api, bens, gastos, derived } = useData()
  const { brl } = useHideValues()
  const [form, setForm] = useState<{ f: BemForm; editing: Possession | null } | null>(null)
  const [del, setDel] = useState<Possession | null>(null)
  const [detail, setDetail] = useState<Possession | null>(null)
  const simples = useViewMode() === 'simples'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const today = todayISO(), month = monthOf(today), lastYear = Number(today.slice(0, 4)) - 1
  const list = bens.list
  const pat = patrimonio(list, derived.portfolio.totalValueCents, liveAccounts(gastos.data).totalCents, month)
  const soon = upcoming(list, today)
  const catName = new Map(gastos.data.categories.map(c => [c.id, c.name]))

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn(); await bens.reload(); setError(null); return true } catch (e) { setError(`${what}: ${errText(e)}`); return false } finally { setBusy(false) }
  }
  const open = (p: Possession | null) => { setDel(null); setError(null); setForm({ f: p ? toBemForm(p) : newBemForm(), editing: p }) }
  const salvar = (f: BemForm, editing: Possession | null) => void run('Não foi possível salvar o bem', () => api.bensRepo.saveBem({ ...validateBem(f, today, editing ?? undefined), id: editing?.id })).then(ok => ok && setForm(null))

  const tenhoCents = pat.investCents + pat.contasCents + pat.bensCents
  const financed = list.map(p => ({ p, debt: debtOf(p, month) })).filter(x => x.debt.cents > 0)
  const share = (c: number) => (tenhoCents > 0 ? Math.max(0, Math.min(100, (c / tenhoCents) * 100)) : 0)
  const tenho: { key: string; label: string; cents: number; bem?: Possession }[] = [
    { key: 'invest', label: 'Investimentos', cents: pat.investCents },
    { key: 'contas', label: 'Saldo nas contas', cents: pat.contasCents },
    ...list.map(p => ({ key: p.id, label: p.name, cents: valueOf(p), bem: p })),
  ].sort((a, b) => b.cents - a.cents)
  const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t py-2.5 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_7rem_8.5rem]'
  // linha de um bem abre o detalhe (editar e apagar ficam lá)
  const listRow = (key: string, label: string, cents: number, of: number, bar: string, bem?: Possession) => {
    const cells = <>
      <span className="truncate text-left text-sm text-foreground">{label}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-muted max-sm:hidden" aria-hidden><span className={cn('block h-full rounded-full', bar)} style={{ width: `${of > 0 ? Math.max(1, (Math.max(0, cents) / of) * 100) : 0}%` }} /></span>
      <span className="text-right font-mono text-sm tabular-nums text-foreground">{brl(cents)}</span>
    </>
    return bem
      ? <Button key={key} type="button" variant="ghost" onClick={() => setDetail(bem)} className={cn(ROW, 'h-auto w-full rounded-none px-1 font-normal hover:bg-accent/50')}>{cells}</Button>
      : <div key={key} className={cn(ROW, 'px-1')}>{cells}</div>
  }

  const bemDetail = (p: Possession) => {
    const value = valueOf(p), gain = p.valueCents != null && p.costCents > 0 ? (p.valueCents - p.costCents) / p.costCents : null
    const n = installmentOf(p, month), debt = debtOf(p, month), end = lastInstallment(p)
    const c = costsOf(p, gastos.data.txns, gastos.categorize, today)
    const ir = irSituacao(p, lastYear)
    const line = (k: string, v: ReactNode, cls?: string) => (
      <div className="flex gap-3 border-t py-2 text-sm"><span className="w-24 shrink-0 text-muted-foreground">{k}</span><span className={cn('min-w-0 flex-1 text-right text-foreground', cls)}>{v}</span></div>
    )
    const d2 = (t: ReactNode) => <div className="text-xs text-muted-foreground">{t}</div>
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start justify-between gap-2 pr-6">
          <span className="flex min-w-0 items-center gap-2.5">
            <IconGlyph name={KIND[p.kind].icon} color={COLOR[p.kind]} size={32} />
            <span className="flex min-w-0 flex-col"><b className="truncate text-sm text-foreground">{p.name}</b><small className={cn(MUTED, 'truncate')}>{KIND[p.kind].label}{p.details ? ` · ${p.details}` : ''}</small></span>
          </span>
          <span className="flex shrink-0 gap-1"><Button size="sm" variant="ghost" disabled={busy} onClick={() => { setDetail(null); open(p) }}>editar</Button><Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => { setDetail(null); setDel(p); setForm(null) }}>apagar</Button></span>
        </div>
        <div>
          <div className="font-mono text-kpi font-semibold tracking-tight tabular-nums text-foreground">{brl(value)}</div>
          <div className={MUTED}>{p.valueCents != null ? `vale hoje${p.valueAt ? `, atualizado em ${brDate(p.valueAt)}` : ''}` : 'valor da compra (informe quanto vale hoje no editar)'}
            {gain !== null && <span className={cn('ml-1.5', gain >= 0 ? 'text-pos' : 'text-destructive')}>{gain >= 0 ? '+' : '−'}{Math.abs(gain * 100).toFixed(1).replace('.', ',')}% sobre a compra</span>}</div>
        </div>
        <div>
          {line('Compra', `${brl(p.costCents)} em ${brDate(p.boughtAt)}`)}
          {isFinanced(p) && <>
            {line('Financiamento', n !== null ? `parcela ${n} de ${p.installmentsTotal} · ${brl(p.installmentCents!)}/mês até ${mmYYYY(end!)}` : end! < month ? `quitado em ${mmYYYY(end!)}` : `${p.installmentsTotal} parcelas de ${brl(p.installmentCents!)} a partir de ${mmYYYY(p.firstInstallment!)}`)}
            {debt.cents > 0 && line('Falta pagar', <><span className="text-destructive">{brl(debt.cents)}</span>{d2(debt.estimated ? 'parcela × parcelas restantes, com juros' : 'saldo devedor informado')}</>)}
          </>}
          {line('Custos', p.categoryIds.length === 0 ? <span className="text-muted-foreground">escolha as categorias de custo no editar</span> : <>
            {c.months ? `${brl(c.avgCents)}/mês em média` : 'sem meses fechados ainda'}{c.thisMonthCents > 0 && ` · ${brl(c.thisMonthCents)} este mês`}
            {d2(<>{p.categoryIds.map(id => catName.get(id) ?? 'categoria apagada').join(', ')}{c.months ? ` · ${brl(c.totalCents)} em ${c.months} ${c.months === 1 ? 'mês' : 'meses'}` : ''}</>)}
          </>)}
          {line('IR', <>Grupo {KIND[p.kind].grupo} · Código {KIND[p.kind].codigo}{ir && d2(`em 31/12/${lastYear}: ${brl(ir.cents)} · discriminação em Declaração IR`)}</>)}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Bens" subtitle="imóveis, carro e o que ainda falta pagar" className="mb-0" actions={<Button size="sm" onClick={() => open(null)}>+ Adicionar bem</Button>} />
      {error && !form && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

      {!simples && <div className="grid grid-cols-1 sm:auto-rows-fr items-stretch gap-4 sm:grid-cols-3">
        <KpiCard about="patrimonio" icon={<Landmark />} label="Patrimônio total" value={<span className={cn(pat.totalCents < 0 ? 'text-destructive' : 'text-primary')}>{brl(pat.totalCents)}</span>} sub="o que eu tenho − o que eu devo" />
        <KpiCard about="mercado" icon={<Building2 />} label="Bens" value={brl(pat.bensCents)} sub={list.length ? `${list.length} ${list.length === 1 ? 'bem' : 'bens'} pelo valor de hoje` : 'nenhum cadastrado'} />
        <KpiCard about="divida" icon={<HandCoins />} label="Falta pagar" value={<span className={cn(pat.dividasCents > 0 && 'text-destructive')}>{brl(pat.dividasCents)}</span>} sub={financed.length ? 'financiamentos em aberto' : 'nada financiado'} />
      </div>}

      <Card className="gap-2.5 p-4">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-mono text-sm tabular-nums">
          <span className="font-sans text-muted-foreground">Tenho</span> <b className="font-semibold text-foreground">{brl(tenhoCents)}</b>
          <span className="text-muted-foreground" aria-label="menos">−</span>
          <span className="font-sans text-muted-foreground">devo</span> <b className="font-semibold text-foreground">{brl(pat.dividasCents)}</b>
          <span className="text-muted-foreground" aria-label="igual a">=</span>
          <b className={cn('font-semibold', pat.totalCents < 0 ? 'text-destructive' : 'text-primary')}>{brl(pat.totalCents)}</b>
        </div>
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${Math.round(share(pat.totalCents))}% é seu, ${Math.round(share(pat.dividasCents))}% ainda é do banco`}>
          <span className="h-full rounded-l-full bg-pos" style={{ width: `${share(pat.totalCents)}%` }} />
          <span className="h-full rounded-r-full bg-destructive" style={{ width: `${share(pat.dividasCents)}%` }} />
        </div>
        <div className="flex justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-xs bg-pos" aria-hidden />{Math.round(share(pat.totalCents))}% é seu</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-xs bg-destructive" aria-hidden />{Math.round(share(pat.dividasCents))}% ainda é do banco</span>
        </div>
      </Card>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <Card className="h-full min-w-0 gap-1 p-4">
          <div className="mb-1 flex items-baseline justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Tenho</h2><span className="font-mono text-xs tabular-nums text-muted-foreground">{brl(tenhoCents)}</span></div>
          {tenho.map(t => listRow(t.key, t.label, t.cents, tenhoCents, 'bg-pos', t.bem))}
        </Card>
        <Card className="h-full min-w-0 gap-1 p-4">
          <div className="mb-1 flex items-baseline justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Devo</h2><span className="font-mono text-xs tabular-nums text-muted-foreground">{brl(pat.dividasCents)}</span></div>
          {financed.length === 0 ? <p className="py-2.5 text-sm text-muted-foreground">Nada financiado.</p>
            : financed.map(({ p, debt }) => listRow(p.id, `Financiamento ${p.name}`, debt.cents, pat.dividasCents, 'bg-destructive', p))}
          <p className={cn(MUTED, 'mt-auto pt-2')}>Fatura do cartão fica em Gastos: ela não entra aqui.</p>
        </Card>
      </div>

      {soon.length > 0 && (
        <Card className="gap-2 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Próximos vencimentos</h2><span className={MUTED}>nos próximos 60 dias</span></div>
          {soon.map(u => (
            <div key={`${u.bem.id}|${u.reminder.name}`} className="flex items-center gap-3 border-t py-2 first:border-t-0">
              <IconGlyph name={KIND[u.bem.kind].icon} color={COLOR[u.bem.kind]} size={26} />
              <span className="flex min-w-0 flex-1 flex-col"><b className="truncate text-sm text-foreground">{u.reminder.name} · {u.bem.name}</b><small className={MUTED}>{brDate(u.date)} · {u.inDays === 0 ? 'hoje' : u.inDays === 1 ? 'amanhã' : `em ${u.inDays} dias`}</small></span>
              <span className="text-right font-mono text-sm tabular-nums">{u.reminder.amountCents != null ? brl(u.reminder.amountCents) : <span className="font-sans text-muted-foreground">sem valor</span>}</span>
            </div>
          ))}
        </Card>
      )}

      {list.length === 0 ? (
        <Card className="items-center gap-3 p-7 text-center">
          <IconGlyph name="house" color={TINT.areia} size={40} />
          <h2 className="text-sm font-semibold text-foreground">Nenhum bem cadastrado</h2>
          <p className="max-w-[520px] text-sm text-muted-foreground">
            Imóvel, carro, moto ou outro bem: quanto custou e quanto vale hoje, o financiamento (a parcela vira sugestão no Orçamento), quanto ele custa por mês pelos seus lançamentos,
            os vencimentos do ano (IPVA, IPTU, seguro) e os dados para a ficha Bens e Direitos do IR.
          </p>
          <Button size="sm" onClick={() => open(null)}>+ Adicionar bem</Button>
        </Card>
      ) : !simples ? (<>
        <h2 className="mt-2 text-sm font-semibold text-foreground">Seus bens</h2>
        <div className="grid grid-cols-1 lg:auto-rows-fr items-stretch gap-4 lg:grid-cols-2">
          {list.map(p => <Card key={p.id} className="h-full min-w-0 p-4">{bemDetail(p)}</Card>)}
        </div>
      </>) : null}

      {form && <FormDialog key={form.editing?.id ?? 'novo'} initial={form.f} editing={form.editing} busy={busy} error={error} today={today} categories={gastos.data.categories.filter(c => c.countsAsSpending)}
        onCancel={() => { setForm(null); setError(null) }} onSave={salvar} onOpenCategorias={onOpenCategorias} />}

      <Dialog open={detail !== null} onOpenChange={o => { if (!o) setDetail(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader className="sr-only"><DialogTitle>{detail?.name}</DialogTitle><DialogDescription>detalhes do bem</DialogDescription></DialogHeader>
          {detail && bemDetail(detail)}
        </DialogContent>
      </Dialog>

      <AlertDialog open={del !== null} onOpenChange={o => { if (!o && !busy) setDel(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar "{del?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>Os lançamentos e as linhas do Orçamento continuam; só o bem some daqui e da Declaração IR.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={busy}
              onClick={e => { e.preventDefault(); if (del) void run('Não foi possível apagar o bem', () => api.bensRepo.deleteBem(del.id)).then(ok => ok && setDel(null)) }}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

const STEPS = ['O bem', 'Financiamento e custos']

/** Adicionar ou editar um bem em 2 passos: o bem primeiro, financiamento, custos e vencimentos depois. */
function FormDialog({ initial, editing, busy, error, today, categories, onCancel, onSave, onOpenCategorias }: {
  initial: BemForm; editing: Possession | null; busy: boolean; error: string | null; today: string; categories: { id: string; name: string }[]
  onCancel(): void; onSave(f: BemForm, editing: Possession | null): void; onOpenCategorias(): void
}) {
  const [f, setF] = useState(initial)
  const [step, setStep] = useState(0)
  const [stepError, setStepError] = useState<string | null>(null)
  const text = (label: string, k: 'name' | 'details' | 'cost' | 'value' | 'down' | 'installment' | 'total' | 'first' | 'debt', placeholder?: string, wide?: boolean) => (
    <Label className={cn(FIELD, wide && 'sm:col-span-2')}>{label}<Input value={f[k]} placeholder={placeholder} onChange={e => setF({ ...f, [k]: e.target.value })} /></Label>
  )
  const setReminder = (i: number, k: 'name' | 'date' | 'amount', v: string) => setF({ ...f, reminders: f.reminders.map((r, j) => (j === i ? { ...r, [k]: v } : r)) })
  // o passo 1 só valida o que está nele: sem financiamento e sem vencimentos, o resto fica para o Salvar
  const next = () => {
    try { validateBem({ ...f, financed: false, reminders: [] }, today, editing ?? undefined); setStepError(null); setStep(1) } catch (e) { setStepError(errText(e)) }
  }
  const shownError = step === 0 ? stepError : error
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onCancel() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Editar ${editing.name}` : 'Novo bem'}</DialogTitle>
          <DialogDescription>Passo {step + 1} de 2 · {STEPS[step]}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1.5" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn('h-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} />)}</div>
        {step === 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5"><span className={MUTED}>Tipo</span>
              <Select ariaLabel="Tipo" value={f.kind} onChange={v => setF(changeKind(f, v as PossessionKind))} options={(Object.keys(KIND) as PossessionKind[]).map(k => ({ value: k, label: KIND[k].label }))} />
            </div>
            {text('Nome', 'name', 'Onix 2024, Apartamento Centro')}
            {text('Detalhes (vão no IR)', 'details', 'placa e Renavam, ou endereço e matrícula', true)}
            <div className="grid gap-1.5"><span className={MUTED}>Data da compra</span><DateField ariaLabel="Data da compra" value={f.boughtAt} onChange={v => setF({ ...f, boughtAt: v })} /></div>
            {text('Valor da compra (R$)', 'cost')}
            {text('Vale hoje (R$, opcional)', 'value')}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Label className="flex w-fit items-center gap-2 text-xs font-normal">
              <Checkbox checked={f.financed} onCheckedChange={v => setF({ ...f, financed: v === true })} /> Financiado
            </Label>
            {f.financed && <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {text('Entrada (R$)', 'down')}
                {text('Parcela (R$)', 'installment')}
                {text('Nº de parcelas', 'total')}
                {text('Primeira parcela', 'first', 'mm/aaaa')}
                {text('Saldo devedor (R$, opcional)', 'debt', undefined, true)}
              </div>
              <p className={MUTED}>A parcela de cada mês aparece como sugestão no Orçamento. Sem o saldo devedor, "falta pagar" é parcela × parcelas restantes (com os juros que ainda vão correr).</p>
            </>}
            <div className="grid gap-1.5">
              <span className={MUTED}>Categorias de custo (o que você gasta com o bem)</span>
              <ToggleGroup type="multiple" variant="outline" size="sm" spacing={1.5} aria-label="Categorias de custo" className="w-full flex-wrap justify-start"
                value={f.categoryIds} onValueChange={v => setF({ ...f, categoryIds: v })}>
                {categories.map(c => <ToggleGroupItem key={c.id} value={c.id} className="rounded-full px-3 data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:text-foreground">{c.name}</ToggleGroupItem>)}
              </ToggleGroup>
              <p className={MUTED}>Dica: crie uma categoria só do bem (ex.: "Carro") em <Button variant="link" size="xs" className="h-auto p-0 text-xs" onClick={onOpenCategorias}>Categorias</Button>, com regras para IPVA, seguro, posto e oficina.</p>
            </div>
            <div className="grid gap-1.5">
              <span className={MUTED}>Vencimentos do ano</span>
              {f.reminders.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <Input className="w-40" aria-label="Nome do vencimento" placeholder="IPVA, Seguro…" value={r.name} onChange={e => setReminder(i, 'name', e.target.value)} />
                  <Input className="w-20" aria-label="Dia e mês" placeholder="dd/mm" value={r.date} onChange={e => setReminder(i, 'date', e.target.value)} />
                  <Input className="w-28" aria-label="Valor (opcional)" placeholder="valor (opcional)" value={r.amount} onChange={e => setReminder(i, 'amount', e.target.value)} />
                  <Button type="button" variant="ghost" aria-label={`Tirar ${r.name || 'vencimento'}`} onClick={() => setF({ ...f, reminders: f.reminders.filter((_, j) => j !== i) })}>tirar</Button>
                </div>
              ))}
              <Button type="button" variant="link" size="xs" className="h-auto w-fit p-0" onClick={() => setF({ ...f, reminders: [...f.reminders, { name: '', date: '', amount: '' }] })}>+ vencimento</Button>
            </div>
          </div>
        )}
        {shownError && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{shownError}</div>}
        <DialogFooter>
          {step === 0
            ? <><Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button><Button size="sm" onClick={next}>Próximo</Button></>
            : <><Button size="sm" variant="ghost" disabled={busy} onClick={() => setStep(0)}>Voltar</Button><Button size="sm" disabled={busy} onClick={() => onSave(f, editing)}>{busy ? 'Salvando…' : 'Salvar'}</Button></>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
