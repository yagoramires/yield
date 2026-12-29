import { Label } from '@/components/ui/label'
import { useState, type ReactNode } from 'react'
import { ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { Barra } from '@/components/Barra'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Select, type Option } from '../../ui/Select'
import type { PlanGroup, PlanItem, PlanSub } from '../../domain/planoAuto'
import { editCents } from '../../domain/money'
import type { Cents } from '../../domain/types'
import { parseMoney } from '../notas/build'

/** O que a linha mostra além do nome e do valor planejado. */
export interface ItemView {
  note?: ReactNode /* linha cinza embaixo do nome */
  status?: ReactNode /* badge ao lado do nome */
  real?: Cents | null /* o que já aconteceu; null: ainda não aconteceu (traço); sem ele, as colunas ficam vazias */
  progress?: { real: Cents; plan: Cents } /* objetivo com total a juntar */
  body?: ReactNode /* aberta: as compras */
  editExtra?: ReactNode /* no modo editar, embaixo da linha */
  onRename?(): void /* linha que aceita apelido: o lápis ao lado do nome */
}
export interface Patch { name?: string; categoryId?: string | null; amountCents?: Cents }

const Chevron = () => <ChevronRight className="size-4.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" aria-hidden />
const COL = 'w-20 shrink-0 text-right sm:w-28'
const Valor = ({ cents }: { cents: Cents }) => <Money cents={cents} sign={cents < 0 ? '−' : undefined} plain />

/** Nomes das colunas da tabela do plano. No celular o planejado desce para baixo do nome. */
export const CabecalhoDoPlano = ({ past }: { past: boolean }) => (
  <div aria-hidden className="flex gap-2 pb-2 text-xs text-muted-foreground"><span className="flex-1" /><span className={cn(COL, 'max-sm:hidden')}>Planejado</span><span className={COL}>{past ? 'No mês' : 'Até agora'}</span><span className={COL}>Diferença</span></div>
)

/** Planejado, até agora e diferença. `boa`: passar do plano é bom; `aberto`: o mês não acabou, então estar abaixo do plano ainda não é bom nem ruim. */
function Colunas({ plan, real, boa, aberto }: { plan: Cents | null; real?: Cents | null; boa?: boolean; aberto: boolean }) {
  const dif = plan === null || real == null ? null : real - plan
  const tone = !dif || (dif < 0 && aberto) ? undefined : dif > 0 === !!boa ? 'pos' : 'destructive'
  return (
    <>
      <span className={cn(COL, 'font-normal text-muted-foreground max-sm:hidden')}><span className="sr-only">planejado </span>{plan === null ? '—' : <Valor cents={plan} />}</span>
      <span className={COL}>{real !== undefined && <><span className="sr-only">no mês </span>{real === null ? '—' : <Valor cents={real} />}</>}</span>
      <span className={cn(COL, !tone && 'font-normal text-muted-foreground')}>{dif !== null && <><span className="sr-only">diferença </span><Money cents={dif} sign={dif > 0 ? '+' : dif < 0 ? '−' : undefined} tone={tone} plain /></>}</span>
    </>
  )
}
const De = ({ plan }: { plan: Cents | null }) => plan !== null && <span className="block text-xs font-normal text-muted-foreground sm:hidden">de <Valor cents={plan} /></span>

/** Linha de dentro de um bloco. No celular o nome fica sozinho em cima e os valores embaixo, para não cortar. */
const Linha = ({ children, plan, ...c }: { children: ReactNode; plan: Cents; real?: Cents | null; boa?: boolean; aberto: boolean }) => (
  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
    <span className="min-w-0 max-sm:basis-full sm:flex-1">{children}</span>
    <span className="flex-1 sm:hidden"><De plan={plan} /></span>
    <Colunas plan={plan} {...c} />
  </span>
)

/** Linha de resultado da tabela: o que sobra até ali. */
export const ResultadoDoPlano = ({ title, sub, plan, real, aberto, final }: { title: string; sub?: string | false; plan: Cents | null; real: Cents | null; aberto: boolean; final?: boolean }) => (
  <div className={cn('flex items-center gap-2 border-t border-foreground/40 py-3 text-sm font-semibold', final && 'border-t-2 border-foreground')}>
    <span className="size-4.5 shrink-0" />
    <span className="flex min-w-0 flex-1"><Sinal>=</Sinal><span className="min-w-0">{title}<De plan={plan} />{sub && <span className="block text-xs font-normal text-muted-foreground">{sub}</span>}</span></span>
    <Colunas plan={plan} real={real} boa aberto={aberto} />
  </div>
)
const Sinal = ({ children }: { children: string }) => <span aria-hidden className="w-6 shrink-0 font-normal text-muted-foreground">({children})</span>

/**
 * Um bloco da tabela do plano (Entradas, Custos fixos, Custos variáveis, Guardado): abre e fecha, categoria › subcategoria com as somas,
 * e no modo editar cada linha vira nome, categoria, valor, "só este mês" e lixeira.
 */
export function PlanoBloco({ title, sign, groups, real, plan, boa, aberto, view, editing, monthLabel, categoryOptions, busy, onChange, onRemove, onMove, onAdd, addLabel, groupAction, extra, footer }: {
  title: string; sign: '+' | '−'
  groups: PlanGroup[]
  real: Cents | null; plan: Cents | null; boa?: boolean /* passar do plano é bom: entrada e guardado */
  aberto: boolean /* o mês ainda não acabou */
  view(it: PlanItem): ItemView
  editing: boolean; monthLabel: string; categoryOptions(it: PlanItem): Option[]; busy: boolean
  onChange(it: PlanItem, patch: Patch, onlyMonth: boolean): void
  onRemove(it: PlanItem, onlyMonth: boolean): void
  onMove(it: PlanItem, onlyMonth: boolean): void /* troca o ajuste deste mês entre "só este mês" e "dali em diante" */
  onAdd(): void; addLabel: string
  groupAction?(g: PlanGroup): ReactNode /* botão no cabeçalho de um grupo */
  extra?: ReactNode; footer?: ReactNode
}) {
  const items = (its: PlanItem[]) => its.map(it => editing
    ? <EditRow key={`${it.key}|${it.name}|${it.categoryId}|${it.amountCents}|${it.edited}`} it={it} extra={view(it).editExtra} monthLabel={monthLabel} options={categoryOptions(it)} busy={busy} onChange={onChange} onRemove={onRemove} onMove={onMove} />
    : <ItemRow key={it.key} it={it} v={view(it)} boa={boa} aberto={aberto} />)
  // soma do que já aconteceu nas linhas do grupo: traço se nenhuma aconteceu, vazio se elas não têm essa informação
  const realDe = (its: PlanItem[]) => its.map(it => view(it).real).reduce<Cents | null | undefined>((s, r) => (r == null ? (s === undefined ? r : s) : (s ?? 0) + r), undefined)
  const linha = (nome: ReactNode, its: PlanItem[], total: Cents, acao?: ReactNode) => (
    <div className="flex items-center gap-2 py-1.5 text-sm font-medium text-foreground">
      <Linha plan={total} real={realDe(its)} boa={boa} aberto={aberto}>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><span className="min-w-0 truncate">{nome}</span><span className="text-xs font-normal text-muted-foreground">{its.length}</span>{acao}</span>
      </Linha>
    </div>
  )

  return (
    <Collapsible className="border-t">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 py-3 text-left text-sm font-semibold text-foreground">
        <Chevron />
        <span className="flex min-w-0 flex-1"><Sinal>{sign}</Sinal><span className="min-w-0">{title}<De plan={plan} /></span></span>
        <Colunas plan={plan} real={real} boa={boa} aberto={aberto} />
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-3 pl-6.5">
        {groups.length === 0 && !extra && <p className="py-3 text-xs text-muted-foreground">Nada aqui neste mês.</p>}
        {groups.map(g => {
          const flat = g.subs.length === 1 && g.subs[0].id === g.id
          // a linha que é a própria categoria (limite, meta) dispensa o cabeçalho repetido
          const solo = (s: PlanSub) => s.items.length === 1 && s.items[0].name === s.name
          if (flat && solo(g.subs[0]) && !editing) return <div key={g.id} className="border-t">{items(g.subs[0].items)}</div>
          return (
            <div key={g.id} className="border-t py-1">
              {linha(g.name, g.subs.flatMap(s => s.items), g.totalCents, groupAction?.(g))}
              {flat ? <div className="border-l pl-3">{items(g.subs[0].items)}</div> : g.subs.map(s => (
                <div key={s.id} className="border-l pl-3">
                  {!(solo(s) && !editing) && linha(<><span className="font-normal text-muted-foreground">{g.name} › </span>{s.name}</>, s.items, s.totalCents)}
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

/** Gasto que apareceu no extrato e não está no plano: a diferença é ele inteiro. */
export const ForaDoPlano = ({ nome, nota, real, acao }: { nome: string; nota: string; real: Cents; acao?: ReactNode }) => (
  <div className="flex items-center gap-2 py-2 text-sm">
    <Linha plan={0} real={real} aberto={false}>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><span className="min-w-0"><span className="block truncate">{nome}</span><span className="block text-2xs text-muted-foreground">{nota}</span></span>{acao}</span>
    </Linha>
  </div>
)

function ItemRow({ it, v, boa, aberto }: { it: PlanItem; v: ItemView; boa?: boolean; aberto: boolean }) {
  const row = (
    <div className="flex min-w-0 items-center gap-2 py-2 text-sm text-foreground">
      {v.body ? <Chevron /> : null}
      <Linha plan={it.amountCents} real={v.real} boa={boa} aberto={aberto}>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="flex max-w-full min-w-0 items-center"><span className="truncate">{it.name}</span>
            {v.onRename && <Button variant="ghost" size="icon-xs" className="-my-1 ml-0.5 shrink-0 text-muted-foreground" aria-label={`Dar um apelido a ${it.name}`} onClick={v.onRename}><Pencil /></Button>}</span>
          {v.status}
          {it.edited && <span className="shrink-0 text-2xs text-muted-foreground">{it.edited === 'mes' ? 'ajustado só neste mês' : 'ajustado'}</span>}</span>
        {v.note && <span className="block truncate text-2xs text-muted-foreground">{v.note}</span>}
        {v.progress && <span className="mt-1 block max-w-64"><Barra real={v.progress.real} plan={v.progress.plan} boa label={it.name} className="h-1.5" /></span>}
      </Linha>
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
  <Badge variant="secondary" className={cn('shrink-0', tone === 'ok' && 'bg-pos/10 text-pos', tone === 'warn' && 'bg-aviso text-s-duvida', tone === 'muted' && 'text-muted-foreground')}>{children}</Badge>
)
