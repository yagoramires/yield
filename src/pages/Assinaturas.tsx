import { MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { KpiCard } from '@/components/KpiCard'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { editCents, formatBRL, monthOf } from '../domain/money'
import type { Subscription } from '../domain/assinaturas'
import { normalizeDescription, NO_FILTER } from '../domain/gastos'
import { todayISO, useData } from '../state/DataProvider'
import { nextCharges, totalsOfSubscriptions } from './categorias/build'
import { ApelidoDialog, type Alvo } from './lancamentos/ApelidoDialog'
import { shortAccountLabel, txnName } from './lancamentos/build'
import { parseMoney } from './notas/build'
import { useCats } from './lancamentos/cats'
import { errText, plural } from '../domain/text'
import { useViewMode } from '../ui/mode'

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dayMonth = (iso: string) => `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`
// detectada há pouco (até 3 cobranças) e sem resposta: pergunta se é assinatura
const NEW_UP_TO = 3

export function Assinaturas({ onOpenLancamentos }: { onOpenLancamentos(): void }) {
  const { api, reload, gastos } = useData()
  const { data, categorize: cat, subscriptions: subs, setFilter, setMonth } = gastos
  const { byId, label } = useCats()
  const simples = useViewMode() === 'simples'
  const [removing, setRemoving] = useState<Subscription | null>(null)
  const [pricing, setPricing] = useState<Subscription | null>(null)
  const [renaming, setRenaming] = useState<Alvo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const today = todayISO()
  const t = totalsOfSubscriptions(subs)
  const next = nextCharges(subs, today, 400).list[0]
  const accounts = new Map(data.accounts.map(a => [a.id, a]))
  const nameOf = (s: Subscription) => gastos.alias(s.name) ?? txnName(s.name)
  const fresh = subs.find(s => s.active && s.charges <= NEW_UP_TO && !(data.confirmedSubs ?? []).includes(s.merchantKey))

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn(); await reload(); setError(null) } catch (e) { setError(`${what}: ${errText(e)}`) }
    setBusy(false)
  }
  const openTxns = (s: Subscription) => { setMonth(monthOf(s.lastDate)); setFilter({ ...NO_FILTER, search: s.name }); onOpenLancamentos() }
  const categoryOf = (s: Subscription) => {
    const desc = s.merchantKey.slice(s.merchantKey.indexOf('|') + 1)
    const last = data.txns.find(x => x.accountId === s.accountId && x.date === s.lastDate && normalizeDescription(x.description) === desc)
    const c = last ? cat(last) : null
    return c ? label(byId.get(c.id) ?? c) : null
  }

  const card = (s: Subscription) => {
    const name = nameOf(s)
    const share = s.active && t.yearlyCents > 0 ? Math.round((s.yearlyCents / t.yearlyCents) * 100) : null
    const where = categoryOf(s)
    return (
      <Card key={s.merchantKey} className={cn('h-full min-w-0 gap-3 p-4', !s.active && 'opacity-70')}>
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-semibold text-foreground" aria-hidden>{name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="truncate text-xs text-muted-foreground">{where ?? shortAccountLabel(accounts.get(s.accountId))}</div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Mais ações de ${name}`}><MoreHorizontal aria-hidden /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openTxns(s)}>Ver lançamentos</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setRenaming({ norms: [normalizeDescription(s.name)], original: txnName(s.name), alias: gastos.alias(s.name) ?? '' })}>Dar um apelido</DropdownMenuItem>
              {s.active && <DropdownMenuItem onSelect={() => setPricing(s)}>Atualizar valor</DropdownMenuItem>}
              {s.active && <DropdownMenuItem disabled={busy} onSelect={() => void run(`Não foi possível cancelar "${name}"`, () => api.gastosRepo.setSubscriptionCanceled(data.canceledSubs, s.merchantKey, today))}>Cancelei</DropdownMenuItem>}
              {s.canceledAt && <DropdownMenuItem disabled={busy} onSelect={() => void run(`Não foi possível desfazer "${name}"`, () => api.gastosRepo.setSubscriptionCanceled(data.canceledSubs, s.merchantKey, null))}>Desfazer cancelamento</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(s)}>Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div>
          <div><Money cents={s.yearlyCents} className="text-xl font-semibold" /> <span className="text-xs text-muted-foreground">por ano</span></div>
          <div className="truncate text-xs text-muted-foreground">
            {s.period === 'mensal' ? `${formatBRL(s.amountCents)} por mês` : 'uma vez por ano'}
            {' · '}{s.active ? (s.nextDate < today ? `atrasada (${dayMonth(s.nextDate)})` : `próxima ${dayMonth(s.nextDate)}`) : s.canceledAt ? `cancelada em ${dayMonth(s.canceledAt)}` : `última em ${dayMonth(s.lastDate)}`}
          </div>
        </div>
        {!simples && share !== null && <div className="flex flex-col gap-1.5"><Progress value={share} className="h-1.5" aria-label={`${share}% do total`} /><span className="text-xs text-muted-foreground">{share}% do que você gasta com assinaturas</span></div>}
        {s.active && (
          <div className="mt-auto border-t pt-3 text-xs">
            {s.informed
              ? <span className="text-muted-foreground">Valor informado por você · a última cobrança foi {formatBRL(s.lastCents)}</span>
              : s.previousAmountCents !== null
              ? <span className="text-s-duvida">Subiu de {formatBRL(s.previousAmountCents)} pra {formatBRL(s.amountCents)} (+{Math.round(((s.amountCents - s.previousAmountCents) / s.previousAmountCents) * 100)}%)</span>
              : <span className="text-muted-foreground">Cancelar economiza <b className="text-foreground">{formatBRL(s.yearlyCents)}</b> por ano</span>}
          </div>
        )}
      </Card>
    )
  }

  const active = subs.filter(s => s.active).sort((a, b) => b.yearlyCents - a.yearlyCents), stopped = subs.filter(s => !s.active)
  return (
    <>
      <PageHeader title="Assinaturas" subtitle={subs.length ? `${plural(t.active, 'ativa', 'ativas')} · ${formatBRL(t.monthlyCents)} por mês · ${formatBRL(t.yearlyCents)} por ano` : 'Cobranças que se repetem todo mês ou todo ano. Compras parceladas não entram.'} />
      {pricing && <ValorDialog sub={pricing} name={nameOf(pricing)} onClose={() => setPricing(null)} />}
      {renaming && <ApelidoDialog alvo={renaming} onClose={() => setRenaming(null)} />}
      {error && <div role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs">{error}</div>}
      {subs.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">Nenhuma cobrança repetida encontrada ainda. Elas aparecem depois de 3 meses de lançamentos.</Card>
      ) : (
        <div className="flex flex-col gap-4">
          <div className={cn('grid auto-rows-fr grid-cols-2 items-stretch gap-4', !simples && 'lg:grid-cols-3')}>
            <KpiCard label="Por mês" value={<Money cents={t.monthlyCents} className="max-sm:text-lg" />} sub="anuais divididas por 12" />
            {!simples && <KpiCard label="Por ano" value={<Money cents={t.yearlyCents} className="max-sm:text-lg" />} sub={plural(t.active, 'assinatura', 'assinaturas')} />}
            <KpiCard className={simples ? undefined : 'col-span-2 lg:col-span-1'} label="Próxima cobrança" value={next ? dayMonth(next.nextDate) : '—'} sub={next ? `${nameOf(next)} · ${formatBRL(next.amountCents)}` : 'nenhuma ativa'} />
          </div>

          {fresh && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sav/40 bg-sav/5 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-semibold" aria-hidden>{nameOf(fresh).charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{nameOf(fresh)} parece uma assinatura nova</div>
                <div className="text-xs text-muted-foreground">{formatBRL(fresh.amountCents)} {fresh.period === 'mensal' ? `todo dia ${Number(fresh.lastDate.slice(8, 10))}` : 'por ano'} · {plural(fresh.charges, 'cobrança seguida', 'cobranças seguidas')} {shortAccountLabel(accounts.get(fresh.accountId)).startsWith('Cartão') ? 'no' : 'na'} {shortAccountLabel(accounts.get(fresh.accountId))}</div>
              </div>
              <div className="flex gap-2 max-sm:w-full">
                <Button size="sm" disabled={busy} onClick={() => void run('Não foi possível confirmar', () => api.gastosRepo.confirmSubscription(fresh.merchantKey))}>É assinatura</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('Não foi possível dispensar', () => api.gastosRepo.dismissSubscription(fresh.merchantKey))}>Não é</Button>
              </div>
            </div>
          )}

          {active.length > 0 && <div className="grid items-stretch gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">{active.map(card)}</div>}
          {!simples && stopped.length > 0 && <>
            <h2 className="mt-2 text-sm font-semibold">Canceladas e paradas · {stopped.length} <span className="font-normal text-muted-foreground">marcadas "cancelei" ou sem cobrança há mais de 45 dias (mensais) ou 400 dias (anuais)</span></h2>
            <div className="grid items-stretch gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">{stopped.map(card)}</div>
          </>}
        </div>
      )}

      <AlertDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {removing ? nameOf(removing) : ''} das assinaturas?</AlertDialogTitle>
            <AlertDialogDescription>Ela não volta a aparecer aqui. Os lançamentos continuam em Lançamentos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={busy} onClick={() => { const s = removing; setRemoving(null); if (s) void run(`Não foi possível excluir "${nameOf(s)}"`, () => api.gastosRepo.dismissSubscription(s.merchantKey)) }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ValorDialog({ sub: s, name, onClose }: { sub: Subscription; name: string; onClose(): void }) {
  const { api, reload } = useData()
  const [value, setValue] = useState(editCents(s.amountCents))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (text: string | null) => {
    setBusy(true)
    try {
      await api.gastosRepo.setSubscriptionPrice(s.merchantKey, text === null ? null : { cents: parseMoney(text, 'Valor'), day: todayISO() })
      await reload(); onClose()
    } catch (e) { setError(`Não foi possível salvar o valor: ${errText(e)}`); setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Atualizar valor de {name}</DialogTitle>
          <DialogDescription>Quanto vai custar {s.period === 'mensal' ? 'por mês' : 'por ano'}. O plano usa esse valor a partir da próxima cobrança; quando ela chegar, vale o que o banco cobrou.</DialogDescription>
        </DialogHeader>
        <Input autoFocus aria-label="Valor" inputMode="decimal" className="font-mono" value={value} disabled={busy} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !busy) void save(value) }} />
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          {s.informed && <Button variant="outline" disabled={busy} onClick={() => void save(null)}>Usar o da última cobrança</Button>}
          <Button disabled={busy} onClick={() => void save(value)}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
