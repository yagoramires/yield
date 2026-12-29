import { Ellipsis, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Possession, PossessionKind } from '../domain/records'
import { costsOf, debtOf, installmentOf, irSituacao, isFinanced, KIND, lastInstallment, patrimonio, upcoming, valueOf } from '../domain/bens'
import { formatCents, monthOf } from '../domain/money'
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
import { Barra } from '@/components/Barra'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { HeroCard, HeroLinhas } from '@/components/HeroCard'
import { Linhas } from '@/components/Linhas'
import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { PageHeader } from '@/components/PageHeader'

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

  // conta no vermelho não é algo que a pessoa tem: entra no que falta pagar
  const vermelhoCents = Math.max(0, -pat.contasCents), devoCents = pat.dividasCents + vermelhoCents
  const tenhoCents = pat.investCents + Math.max(0, pat.contasCents) + pat.bensCents
  const financed = list.map(p => ({ p, debt: debtOf(p, month) })).filter(x => x.debt.cents > 0)
  const meu = tenhoCents > 0 ? Math.max(0, Math.min(100, Math.round((pat.totalCents / tenhoCents) * 100))) : 0
  const tenho = [
    { label: 'Investimentos', value: pat.investCents },
    { label: 'Saldo nas contas', value: Math.max(0, pat.contasCents) },
    ...list.map(p => ({ label: p.name, value: valueOf(p), onClick: () => setDetail(p) })),
  ].filter(t => t.value > 0).sort((a, b) => b.value - a.value).map((t, i) => ({ ...t, color: `var(--chart-${(i % 5) + 1})` }))

  const bemDetail = (p: Possession) => {
    const value = valueOf(p), gain = p.valueCents != null && p.costCents > 0 ? (p.valueCents - p.costCents) / p.costCents : null
    const n = installmentOf(p, month), debt = debtOf(p, month), end = lastInstallment(p)
    const c = costsOf(p, gastos.data.txns, gastos.categorize, today)
    const ir = irSituacao(p, lastYear)
    const d2 = (t: ReactNode) => <div className="text-xs text-muted-foreground">{t}</div>
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-center gap-3 pr-6">
          <IconGlyph name={KIND[p.kind].icon} color={COLOR[p.kind]} size={36} />
          <span className="flex min-w-0 flex-col"><b className="truncate text-base font-semibold">{p.name}</b><small className={cn(MUTED, 'truncate')}>{KIND[p.kind].label}{p.details ? `, ${p.details}` : ''}</small></span>
        </div>
        <div>
          <Money cents={value} className="cifra-g text-3xl font-semibold tracking-tight" />
          <div className={MUTED}>{p.valueCents != null ? `vale hoje${p.valueAt ? `, atualizado em ${brDate(p.valueAt)}` : ''}` : 'valor da compra (informe quanto vale hoje no editar)'}
            {gain !== null && <span className={cn('ml-1.5', gain >= 0 ? 'text-pos' : 'text-destructive')}>{gain >= 0 ? '+' : '−'}{Math.abs(gain * 100).toFixed(1).replace('.', ',')}% sobre a compra</span>}</div>
        </div>
        <Linhas items={[
          ['Compra', `${brl(p.costCents)} em ${brDate(p.boughtAt)}`],
          isFinanced(p) && ['Financiamento', n !== null ? `parcela ${n} de ${p.installmentsTotal}, ${brl(p.installmentCents!)} por mês até ${mmYYYY(end!)}` : end! < month ? `quitado em ${mmYYYY(end!)}` : `${p.installmentsTotal} parcelas de ${brl(p.installmentCents!)} a partir de ${mmYYYY(p.firstInstallment!)}`],
          debt.cents > 0 && ['Falta pagar', <>{brl(debt.cents)}{d2(debt.estimated ? 'parcela × parcelas restantes, com juros' : 'saldo devedor informado')}</>],
          ['Custos', p.categoryIds.length === 0 ? <span className="text-muted-foreground">escolha as categorias de custo no editar</span> : <>
            {c.months ? `${brl(c.avgCents)} por mês em média` : 'sem meses fechados ainda'}{c.thisMonthCents > 0 && `, ${brl(c.thisMonthCents)} este mês`}
            {d2(<>{p.categoryIds.map(id => catName.get(id) ?? 'categoria apagada').join(', ')}{c.months ? `, ${brl(c.totalCents)} em ${c.months} ${c.months === 1 ? 'mês' : 'meses'}` : ''}</>)}
          </>],
          ['Imposto de Renda', <>Grupo {KIND[p.kind].grupo}, código {KIND[p.kind].codigo}{ir && d2(`em 31/12/${lastYear}: ${brl(ir.cents)}. A discriminação está na Pré-declaração.`)}</>],
        ]} />
        <div className="flex flex-wrap gap-2.5">
          <Button disabled={busy} onClick={() => { setDetail(null); open(p) }}>Editar</Button>
          <Button variant="outline" className="text-destructive" disabled={busy} onClick={() => { setDetail(null); setDel(p); setForm(null) }}>Apagar</Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <PageHeader title="Bens" actions={<Button onClick={() => open(null)}><Plus aria-hidden />Adicionar bem</Button>} />
      {error && !form && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <HeroCard label="Seu patrimônio, já sem as dívidas" value={<Money cents={pat.totalCents} />}
        side={<HeroLinhas items={[{ label: 'Tudo que você tem', value: <Money cents={tenhoCents} /> }, { label: 'Falta pagar', value: <Money cents={devoCents} sign={devoCents > 0 ? '−' : undefined} /> }]} />}>
        {devoCents > 0 ? `${meu}% do que você tem já é seu` : 'Nada financiado: tudo que você tem já é seu'}
      </HeroCard>

      {tenho.length > 0 && <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h2 className="text-base font-semibold">Do que é feito</h2><span className={MUTED}>você tem {brl(tenhoCents)}</span></div>
        <StackedBar segments={tenho} format={formatCents} />
        {devoCents > 0 && <div className="flex flex-col gap-2 border-t pt-4 text-sm">
          {financed.map(({ p, debt }) => <div key={p.id} className="flex items-baseline justify-between gap-3"><span className="min-w-0">Falta pagar: {p.name}</span><Money cents={debt.cents} sign="−" className="cifra-m shrink-0 font-semibold" /></div>)}
          {vermelhoCents > 0 && <div className="flex items-baseline justify-between gap-3"><span className="min-w-0">Contas no vermelho</span><Money cents={vermelhoCents} sign="−" className="cifra-m shrink-0 font-semibold" /></div>}
        </div>}
        <p className={MUTED}>{list.length > 1 && <>Só os bens somam {brl(pat.bensCents)}. </>}A fatura do cartão fica em Gastos e não entra aqui.</p>
      </Card>}

      {soon.length > 0 && (
        <Card className="gap-0">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-semibold">Vence logo</h2><span className={MUTED}>nos próximos 60 dias</span></div>
          <div className="divide-y">
            {soon.map(u => (
              <div key={`${u.bem.id}|${u.reminder.name}`} className="flex items-center gap-3 py-2.5 last:pb-0">
                <span className="min-w-0 flex-1"><b className="block truncate text-sm font-semibold">{u.reminder.name}, {u.bem.name}</b><small className={MUTED}>{brDate(u.date).slice(0, 5)}, {u.inDays === 0 ? 'hoje' : u.inDays === 1 ? 'amanhã' : `em ${u.inDays} dias`}</small></span>
                {u.reminder.amountCents != null ? <Money plain cents={u.reminder.amountCents} className="text-sm font-semibold" /> : <span className={MUTED}>sem valor</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {list.length === 0 ? (
        <Card className="items-center gap-3 py-10 text-center">
          <IconGlyph name="house" color={TINT.areia} size={40} />
          <h2 className="text-base font-semibold">Nenhum bem cadastrado</h2>
          <p className="max-w-[520px] text-sm text-muted-foreground">
            Imóvel, carro, moto ou outro bem: quanto custou e quanto vale hoje, o financiamento (a parcela vira sugestão no Orçamento), quanto ele custa por mês pelos seus lançamentos,
            os vencimentos do ano (IPVA, IPTU, seguro) e os dados para a ficha Bens e Direitos do IR.
          </p>
          <Button onClick={() => open(null)}><Plus aria-hidden />Adicionar bem</Button>
        </Card>
      ) : (
        <div className="grid items-start gap-4.5 md:grid-cols-2 md:gap-6">
          {list.map(p => {
            const value = valueOf(p), debt = debtOf(p, month).cents, seu = value > 0 ? Math.max(0, Math.round((1 - debt / value) * 100)) : 0
            return (
              <Card key={p.id} className="min-w-0 gap-3">
                <div className="flex items-center gap-2.5">
                  <IconGlyph name={KIND[p.kind].icon} color={COLOR[p.kind]} size={36} />
                  <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold">{p.name}</h2><p className={cn(MUTED, 'truncate')}>{KIND[p.kind].label}, {p.valueCents != null && p.valueAt ? `valor de ${brDate(p.valueAt)}` : `comprado em ${p.boughtAt.slice(0, 4)}`}</p></div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Opções de ${p.name}`}><Ellipsis aria-hidden /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDetail(p)}>Ver detalhes</DropdownMenuItem>
                      <DropdownMenuItem disabled={busy} onSelect={() => open(p)}>Editar</DropdownMenuItem>
                      <DropdownMenuItem disabled={busy} variant="destructive" onSelect={() => { setDel(p); setForm(null) }}>Apagar</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <Money cents={value} className="cifra-g text-2xl font-semibold tracking-tight sm:text-3xl" />
                <Barra boa real={value - debt} plan={value} label={`Quanto de ${p.name} já é seu`} />
                <p className={MUTED}>{debt > 0 ? `${seu}% já é seu, falta pagar ${brl(debt)}` : 'Quitado, é todo seu'}</p>
              </Card>
            )
          })}
        </div>
      )}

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
    </>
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
          <DialogDescription>Passo {step + 1} de 2: {STEPS[step].toLowerCase()}</DialogDescription>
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
                  <Button type="button" variant="ghost" aria-label={`Tirar ${r.name || 'vencimento'}`} onClick={() => setF({ ...f, reminders: f.reminders.filter((_, j) => j !== i) })}>Tirar</Button>
                </div>
              ))}
              <Button type="button" variant="link" size="xs" className="h-auto w-fit p-0" onClick={() => setF({ ...f, reminders: [...f.reminders, { name: '', date: '', amount: '' }] })}>Adicionar vencimento</Button>
            </div>
          </div>
        )}
        {shownError && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{shownError}</div>}
        <DialogFooter>
          {step === 0
            ? <><Button variant="ghost" disabled={busy} onClick={onCancel}>Cancelar</Button><Button onClick={next}>Próximo</Button></>
            : <><Button variant="ghost" disabled={busy} onClick={() => setStep(0)}>Voltar</Button><Button disabled={busy} onClick={() => onSave(f, editing)}>{busy ? 'Salvando…' : 'Salvar'}</Button></>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
