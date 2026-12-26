import { MoreHorizontal, Plus } from 'lucide-react'
import { useState } from 'react'
import { HeroCard, HeroList } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { editCents, formatBRL, monthOf } from '../domain/money'
import { chargesOf, defaultTerms, MANUAL, nextDue, STOPPED_AFTER, termsOf, type ManualSub, type Subscription } from '../domain/assinaturas'
import { fold, normalizeDescription, NO_FILTER } from '../domain/gastos'
import { todayISO, useData } from '../state/DataProvider'
import { nextCharges, totalsOfSubscriptions } from './categorias/build'
import { ApelidoDialog, type Alvo } from './lancamentos/ApelidoDialog'
import { shortAccountLabel, txnName } from './lancamentos/build'
import { parseMoney } from './notas/build'
import { useCats } from './lancamentos/cats'
import { errText, plural } from '../domain/text'
import { LetterGlyph } from '../ui/CategoryIcon'
import { DateField } from '../ui/DateField'
import { ico, ICO_BAR, tintOf } from '../ui/palette'
import { useViewMode } from '../ui/mode'
import { Select } from '../ui/Select'

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dayMonth = (iso: string) => `${iso.slice(8, 10)} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`
// detectada há pouco (até 3 cobranças) e sem resposta: pergunta se é assinatura
const NEW_UP_TO = 3

export function Assinaturas({ onOpenLancamentos }: { onOpenLancamentos(): void }) {
  const { api, reload, gastos } = useData()
  const { data, subscriptions: subs, setFilter, setMonth } = gastos
  const { byId, label } = useCats()
  const simples = useViewMode() === 'simples'
  const [removing, setRemoving] = useState<Subscription | null>(null)
  const [editing, setEditing] = useState<Subscription | 'nova' | null>(null) // adicionada à mão
  const [pricing, setPricing] = useState<Subscription | null>(null)
  const [renaming, setRenaming] = useState<Alvo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const today = todayISO()
  const t = totalsOfSubscriptions(subs)
  const next = nextCharges(subs, today, 400).list.slice(0, 3)
  const accounts = new Map(data.accounts.map(a => [a.id, a]))
  const nameOf = (s: Subscription) => (s.manual ? s.name : gastos.alias(s.name) ?? txnName(s.name))
  const fresh = subs.find(s => s.active && !s.manual && s.charges <= NEW_UP_TO && !(data.confirmedSubs ?? []).includes(s.merchantKey))

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn(); await reload(); setError(null) } catch (e) { setError(`${what}: ${errText(e)}`) }
    setBusy(false)
  }
  const openTxns = (s: Subscription) => { setMonth(monthOf(s.lastDate!)); setFilter({ ...NO_FILTER, search: s.manual?.description ?? s.name }); onOpenLancamentos() }
  const categoryOf = (s: Subscription) => {
    const c = s.categoryId ? byId.get(s.categoryId) : undefined
    return c ? label(c) : null
  }

  const card = (s: Subscription) => {
    const name = nameOf(s)
    const share = s.active && t.yearlyCents > 0 ? Math.round((s.yearlyCents / t.yearlyCents) * 100) : null
    const where = categoryOf(s)
    return (
      <Card key={s.merchantKey} className={cn('h-full min-w-0 gap-3 p-4', !s.active && 'opacity-70')}>
        <div className="flex items-start gap-3">
          <LetterGlyph name={name} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="truncate text-xs text-muted-foreground">{where ?? shortAccountLabel(accounts.get(s.accountId))}</div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Mais ações de ${name}`}><MoreHorizontal aria-hidden /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {s.lastDate && <DropdownMenuItem onSelect={() => openTxns(s)}>Ver lançamentos</DropdownMenuItem>}
              {s.manual ? <DropdownMenuItem onSelect={() => setEditing(s)}>Editar</DropdownMenuItem> : <DropdownMenuItem onSelect={() => setRenaming({ norms: [normalizeDescription(s.name)], original: txnName(s.name), alias: gastos.alias(s.name) ?? '' })}>Dar um apelido</DropdownMenuItem>}
              {s.active && !s.manual && <DropdownMenuItem onSelect={() => setPricing(s)}>Atualizar valor</DropdownMenuItem>}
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
            {' · '}{s.active ? (s.nextDate < today ? `atrasada (${dayMonth(s.nextDate)})` : `próxima ${dayMonth(s.nextDate)}`) : s.canceledAt ? `cancelada em ${dayMonth(s.canceledAt)}` : s.refundedAt ? `estornada em ${dayMonth(s.refundedAt)}` : s.lastDate && `última em ${dayMonth(s.lastDate)}`}
          </div>
        </div>
        {!simples && share !== null && <div className="flex flex-col gap-1.5"><Progress value={share} style={ico(tintOf(name))} className={cn('h-1.5', ICO_BAR)} aria-label={`${share}% do total`} /><span className="text-xs text-muted-foreground">{share}% do que você gasta com assinaturas</span></div>}
        {s.active && (!s.lastDate || s.informed || s.previousAmountCents !== null) && (
          <div className="mt-auto border-t pt-3 text-xs">
            {!s.lastDate
              ? <span className="text-muted-foreground">Adicionada por você · ainda não apareceu no extrato</span>
              : s.informed
              ? <span className="text-muted-foreground">Valor informado por você · a última cobrança foi {formatBRL(s.lastCents)}</span>
              : s.previousAmountCents !== null && <span className="text-s-duvida">Subiu de {formatBRL(s.previousAmountCents)} pra {formatBRL(s.amountCents)} (+{Math.round(((s.amountCents - s.previousAmountCents) / s.previousAmountCents) * 100)}%)</span>}
          </div>
        )}
      </Card>
    )
  }

  const active = subs.filter(s => s.active).sort((a, b) => b.yearlyCents - a.yearlyCents), stopped = subs.filter(s => !s.active)
  return (
    <>
      <PageHeader title="Assinaturas" subtitle={subs.length ? plural(t.active, 'ativa', 'ativas') : 'Cobranças que se repetem todo mês ou todo ano. Compras parceladas não entram.'}
        actions={<Button size="sm" onClick={() => setEditing('nova')}><Plus aria-hidden />Adicionar assinatura</Button>} />
      {editing && <ManualDialog sub={editing === 'nova' ? null : editing} onClose={() => setEditing(null)} />}
      {pricing && <ValorDialog sub={pricing} name={nameOf(pricing)} onClose={() => setPricing(null)} />}
      {renaming && <ApelidoDialog alvo={renaming} onClose={() => setRenaming(null)} />}
      {error && <div role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs">{error}</div>}
      {subs.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">Nenhuma cobrança repetida encontrada ainda. Elas aparecem depois de 3 meses de lançamentos, ou agora mesmo em "Adicionar assinatura".</Card>
      ) : (
        <div className="flex flex-col gap-4">
          <HeroCard label="Por mês, suas assinaturas custam" value={<Money cents={t.monthlyCents} />}
            side={<HeroList title="Próximas cobranças" items={next.map(n => ({ key: n.merchantKey, name: nameOf(n), detail: n.nextDate < today ? 'atrasada' : dayMonth(n.nextDate), value: <Money cents={n.amountCents} /> }))} />}>
            <b className="text-foreground">{formatBRL(t.yearlyCents)}</b> por ano{t.active > 1 && !simples && <>. A mais cara é <b className="text-foreground">{nameOf(active[0])}</b>, {Math.round((active[0].yearlyCents / t.yearlyCents) * 100)}% do total</>}.
          </HeroCard>

          {fresh && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sav/40 bg-sav/5 p-3">
              <LetterGlyph name={nameOf(fresh)} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{nameOf(fresh)} parece uma assinatura nova</div>
                <div className="text-xs text-muted-foreground">{formatBRL(fresh.amountCents)} {fresh.period === 'mensal' ? `todo dia ${Number(fresh.lastDate!.slice(8, 10))}` : 'por ano'} · {plural(fresh.charges, 'cobrança até agora', 'cobranças seguidas')} {shortAccountLabel(accounts.get(fresh.accountId)).startsWith('Cartão') ? 'no' : 'na'} {shortAccountLabel(accounts.get(fresh.accountId))}</div>
              </div>
              <div className="flex gap-2 max-sm:w-full">
                <Button size="sm" disabled={busy} onClick={() => void run('Não foi possível confirmar', () => api.gastosRepo.confirmSubscription(fresh.merchantKey))}>É assinatura</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('Não foi possível dispensar', () => api.gastosRepo.dismissSubscription(fresh.merchantKey))}>Não é</Button>
              </div>
            </div>
          )}

          {active.length > 0 && <div className="grid items-stretch gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">{active.map(card)}</div>}
          {!simples && stopped.length > 0 && <>
            <h2 className="mt-2 text-sm font-semibold">Canceladas e paradas · {stopped.length} <span className="font-normal text-muted-foreground">marcadas "cancelei" ou sem cobrança há mais de {STOPPED_AFTER.mensal} dias (mensais) ou {STOPPED_AFTER.anual} dias (anuais)</span></h2>
            <div className="grid items-stretch gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">{stopped.map(card)}</div>
          </>}
        </div>
      )}

      <AlertDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {removing ? nameOf(removing) : ''} das assinaturas?</AlertDialogTitle>
            <AlertDialogDescription>{removing?.manual ? 'Ela sai daqui e do plano deste mês em diante.' : 'Ela não volta a aparecer aqui.'} Os lançamentos continuam em Lançamentos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={busy} onClick={() => { const s = removing; setRemoving(null); if (s) void run(`Não foi possível excluir "${nameOf(s)}"`, () => s.manual ? api.gastosRepo.saveManualSubscription(s.merchantKey, null) : api.gastosRepo.dismissSubscription(s.merchantKey)) }}>Excluir</AlertDialogAction>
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

const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'

/** Adiciona (ou edita) uma assinatura pelo nome: acha as cobranças no extrato e, enquanto a pessoa não mexe, copia valor e data da última. */
function ManualDialog({ sub: s, onClose }: { sub: Subscription | null; onClose(): void }) {
  const { api, reload, gastos: { data, categorize, subscriptions } } = useData()
  const saved = s ? data.manualSubs?.[s.merchantKey] : undefined
  const today = todayISO()
  const [name, setName] = useState(saved?.name ?? '')
  const [text, setText] = useState(saved ? saved.terms.join(', ') : null)
  const [value, setValue] = useState(s ? editCents(s.amountCents) : null)
  const [date, setDate] = useState(s ? s.nextDate : null)
  const [period, setPeriod] = useState<ManualSub['period']>(saved?.period ?? 'mensal')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const terms = text === null ? defaultTerms(name) : termsOf(text)
  const found = chargesOf(data.txns, categorize, terms), last = found.at(-1)
  const cents = value ?? (last ? editCents(-last.amountCents) : '')
  const due = date ?? (last ? nextDue(last.date, period, today) : '')
  const names = [...new Set(found.map(t => txnName(t.description)))]

  const save = async () => {
    if (!name.trim()) return setError('Diga o nome da assinatura.')
    if (!terms.length) return setError('Diga como ela aparece no extrato, com 3 letras ou mais.')
    if (subscriptions.some(x => x.manual && x.merchantKey !== s?.merchantKey && fold(x.name) === fold(name))) return setError(`${name.trim()} já está nas suas assinaturas.`)
    if (!due) return setError('Diga a data da próxima cobrança.')
    setBusy(true)
    try {
      const sub: ManualSub = { name: name.trim(), terms, cents: parseMoney(cents, 'Valor'), day: today, due, period }
      await api.gastosRepo.saveManualSubscription(s?.merchantKey ?? `${MANUAL}${crypto.randomUUID()}`, sub)
      await reload(); onClose()
    } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`); setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{s ? `Editar ${s.name}` : 'Adicionar assinatura'}</DialogTitle>
          <DialogDescription>Quando a cobrança chegar, o yield reconhece pelo nome no extrato e atualiza o valor e a data.</DialogDescription>
        </DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={e => { e.preventDefault(); if (!busy) void save() }}>
          <Label className={cn(FIELD, 'col-span-2')}>Nome<Input autoFocus placeholder="ex.: Vivo" maxLength={60} value={name} disabled={busy} onChange={e => setName(e.target.value)} /></Label>
          <div className="col-span-2 grid gap-1.5">
            <Label className={FIELD}>Como aparece no extrato (separe por vírgula)<Input value={text ?? terms.join(', ')} disabled={busy} onChange={e => setText(e.target.value)} /></Label>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {!terms.length ? 'Uma palavra já basta, como "vivo".'
                : !last ? 'Nada no extrato com esse nome ainda. Quando a cobrança chegar, o yield reconhece.'
                : <><b className="text-foreground">{plural(found.length, 'cobrança encontrada', 'cobranças encontradas')}</b>: {names.slice(0, 3).join(', ')}{names.length > 3 && ` e mais ${names.length - 3}`} · última {formatBRL(-last.amountCents)} em {dayMonth(last.date)}</>}
            </p>
          </div>
          <Label className={FIELD}>Valor<Input inputMode="decimal" placeholder="0,00" value={cents} disabled={busy} onChange={e => setValue(e.target.value)} /></Label>
          <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Próxima cobrança</span><DateField ariaLabel="Próxima cobrança" value={due} onChange={setDate} /></div>
          <div className="col-span-2 grid gap-1.5"><span className="text-xs text-muted-foreground">Repete</span>
            <Select ariaLabel="Repete" value={period} disabled={busy} onChange={v => setPeriod(v as ManualSub['period'])} options={[{ value: 'mensal', label: 'Todo mês' }, { value: 'anual', label: 'Todo ano' }]} /></div>
          {error && <p role="alert" className="col-span-2 text-xs text-destructive">{error}</p>}
          <DialogFooter className="col-span-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={busy}>{s ? 'Salvar' : 'Adicionar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
