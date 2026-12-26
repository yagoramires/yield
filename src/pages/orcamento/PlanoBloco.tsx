import { Label } from '@/components/ui/label'
import { useState, type ReactNode } from 'react'
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { Select, type Option } from '../../ui/Select'
import type { PlanGroup, PlanItem, PlanSub } from '../../domain/planoAuto'
import { editCents } from '../../domain/money'
import type { Cents } from '../../domain/types'
import { parseMoney } from '../notas/build'

export type Tone = 'pos' | 'destructive' | 'sav'
/** O que a linha mostra além do nome e do valor planejado. */
export interface ItemView {
  note?: ReactNode /* linha cinza embaixo do nome */
  status?: ReactNode /* badge à direita */
  value?: ReactNode /* troca o valor (ex.: gasto / limite) */
  progress?: { real: Cents; plan: Cents }
  body?: ReactNode /* aberta: as compras */
  editExtra?: ReactNode /* no modo editar, embaixo da linha */
  onRename?(): void /* linha que aceita apelido: o lápis ao lado do nome */
}
export interface Patch { name?: string; categoryId?: string | null; amountCents?: Cents }

const pct = (real: Cents, plan: Cents) => (plan > 0 ? (real / plan) * 100 : real > 0 ? 100 : 0)

export function Bar({ real, plan, tone }: { real: Cents; plan: Cents; tone?: Tone }) {
  const over = real > plan
  return <Progress value={Math.min(100, pct(real, plan))} className={cn('h-1.5 bg-muted', over && tone !== 'sav' && '[&>[data-slot=progress-indicator]]:bg-destructive', tone === 'sav' && '[&>[data-slot=progress-indicator]]:bg-sav')} />
}

const Chevron = () => <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" aria-hidden />

/**
 * Um bloco do plano do mês (Entradas, Custos fixos, Custos variáveis, Guardado): abre e fecha, categoria › subcategoria com as somas,
 * e no modo editar cada linha vira nome, categoria, valor, "só este mês" e lixeira.
 */
export function PlanoBloco({ title, sub, tone, sign, groups, totalCents, view, editing, monthLabel, categoryOptions, busy, onChange, onRemove, onMove, onAdd, addLabel, groupAction, extra, footer, defaultOpen }: {
  title: string; sub: ReactNode; tone: Tone; sign: '+' | '−'
  groups: PlanGroup[]; totalCents: Cents
  view(it: PlanItem): ItemView
  editing: boolean; monthLabel: string; categoryOptions(it: PlanItem): Option[]; busy: boolean
  onChange(it: PlanItem, patch: Patch, onlyMonth: boolean): void
  onRemove(it: PlanItem, onlyMonth: boolean): void
  onMove(it: PlanItem, onlyMonth: boolean): void /* troca o ajuste deste mês entre "só este mês" e "dali em diante" */
  onAdd(): void; addLabel: string
  groupAction?(g: PlanGroup): ReactNode /* botão no cabeçalho de um grupo */
  extra?: ReactNode; footer?: ReactNode; defaultOpen?: boolean
}) {
  const money = (c: Cents, cls?: string) => <Money cents={c} sign={sign} tone={tone} className={cls} />
  const items = (its: PlanItem[]) => its.map(it => editing
    ? <EditRow key={`${it.key}|${it.name}|${it.categoryId}|${it.amountCents}|${it.edited}`} it={it} extra={view(it).editExtra} monthLabel={monthLabel} options={categoryOptions(it)} busy={busy} onChange={onChange} onRemove={onRemove} onMove={onMove} />
    : <ItemRow key={it.key} it={it} v={view(it)} money={money} tone={tone} />)

  return (
    <Collapsible defaultOpen={defaultOpen} className="rounded-lg border bg-card">
      <CollapsibleTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-left">
        <Chevron />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
        {money(totalCents, 'text-base font-semibold')}
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t px-4 pb-3">
        {groups.length === 0 && !extra && <p className="py-3 text-xs text-muted-foreground">Nada aqui neste mês.</p>}
        {groups.map(g => {
          const flat = g.subs.length === 1 && g.subs[0].id === g.id
          // a linha que é a própria categoria (limite, meta) dispensa o cabeçalho repetido
          const solo = (s: PlanSub) => s.items.length === 1 && s.items[0].name === s.name
          if (flat && solo(g.subs[0]) && !editing) return <div key={g.id} className="border-b py-1 last:border-b-0">{items(g.subs[0].items)}</div>
          return (
            <div key={g.id} className="border-b py-2 last:border-b-0">
              <div className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{g.name}</span>
                {groupAction?.(g)}
                <span className="text-xs text-muted-foreground">{g.subs.reduce((n, s) => n + s.items.length, 0)}</span>
                {money(g.totalCents, 'text-sm font-medium')}
              </div>
              {flat ? items(g.subs[0].items) : g.subs.map(s => (
                <div key={s.id} className="ml-3 border-l pl-3">
                  {!(solo(s) && !editing) && <div className="flex items-center gap-2 pt-1.5 text-xs text-muted-foreground">
                    <span className="min-w-0 flex-1 truncate">{g.name} › <span className="text-foreground">{s.name}</span></span>
                    {money(s.totalCents, 'text-xs')}
                  </div>}
                  {items(s.items)}
                </div>
              ))}
            </div>
          )
        })}
        {extra}
        {editing && <Button variant="ghost" size="sm" className="mt-2" disabled={busy} onClick={onAdd}><Plus />{addLabel}</Button>}
        {footer}
      </CollapsibleContent>
    </Collapsible>
  )
}

function ItemRow({ it, v, money, tone }: { it: PlanItem; v: ItemView; money(c: Cents, cls?: string): ReactNode; tone: Tone }) {
  const row = (
    <div className="flex min-w-0 items-center gap-2 py-1.5">
      {v.body ? <Chevron /> : null}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center text-sm text-foreground"><span className="truncate">{it.name}</span>
          {v.onRename && <Button variant="ghost" size="icon-xs" className="-my-1 ml-0.5 shrink-0 text-muted-foreground" aria-label={`Dar um apelido a ${it.name}`} onClick={v.onRename}><Pencil /></Button>}
          {it.edited && <span className="ml-1.5 shrink-0 text-2xs text-muted-foreground">{it.edited === 'mes' ? 'ajustado só neste mês' : 'ajustado'}</span>}</span>
        {v.note && <span className="block truncate text-2xs text-muted-foreground">{v.note}</span>}
        {v.progress && <span className="mt-1 block max-w-64"><Bar real={v.progress.real} plan={v.progress.plan} tone={tone} /></span>}
      </span>
      {v.status}
      <span className="min-w-24 text-right text-sm sm:min-w-28">{v.value ?? money(it.amountCents)}</span>
    </div>
  )
  if (!v.body) return row
  return (
    <Collapsible>
      <CollapsibleTrigger className="group w-full text-left">{row}</CollapsibleTrigger>
      <CollapsibleContent className="mb-1 ml-6 rounded-md bg-muted/40 px-3 py-1.5">{v.body}</CollapsibleContent>
    </Collapsible>
  )
}

function EditRow({ it, extra, monthLabel, options, busy, onChange, onRemove, onMove }: {
  it: PlanItem; extra?: ReactNode; monthLabel: string; options: Option[]; busy: boolean
  onChange(it: PlanItem, patch: Patch, onlyMonth: boolean): void; onRemove(it: PlanItem, onlyMonth: boolean): void; onMove(it: PlanItem, onlyMonth: boolean): void
}) {
  const [only, setOnly] = useState(it.edited === 'mes')
  const [name, setName] = useState(it.name)
  const [amount, setAmount] = useState(editCents(it.amountCents))
  const [error, setError] = useState<string | null>(null)
  const saveAmount = () => {
    try {
      const cents = amount.trim() ? parseMoney(amount, 'Valor') : 0
      setError(null)
      if (cents !== it.amountCents) onChange(it, { amountCents: cents }, only)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <div className="border-b border-dashed py-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Nome" className="h-8 min-w-36 flex-1 text-xs" value={name} disabled={busy} onChange={e => setName(e.target.value)}
          onBlur={() => { if (name.trim() && name.trim() !== it.name) onChange(it, { name: name.trim() }, only) }} />
        <Select small ariaLabel="Categoria › Sub" value={it.categoryId ?? ''} options={options} disabled={busy} onChange={v => onChange(it, { categoryId: v || null }, only)} />
        <Input aria-label="Valor" inputMode="decimal" className="h-8 w-28 text-right font-mono text-xs" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} onBlur={saveAmount} />
        <Label className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
          <Checkbox checked={only} disabled={busy} onCheckedChange={c => { setOnly(!!c); if (it.edited) onMove(it, !!c) }} />só {monthLabel}
        </Label>
        <Button variant="ghost" size="icon-sm" aria-label={`Tirar ${it.name} do plano`} disabled={busy} onClick={() => onRemove(it, only)}><Trash2 /></Button>
      </div>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      {extra}
    </div>
  )
}

export const StatusBadge = ({ children, tone }: { children: ReactNode; tone?: 'ok' | 'warn' | 'muted' }) => (
  <Badge variant="outline" className={cn('shrink-0 text-2xs font-normal', tone === 'ok' && 'border-pos/40 text-pos', tone === 'warn' && 'border-s-duvida/50 text-s-duvida', tone === 'muted' && 'text-muted-foreground')}>{children}</Badge>
)
