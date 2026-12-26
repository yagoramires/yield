import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import type { PlanCategory } from '../../domain/categoriaPlano'
import { formatBRL } from '../../domain/money'
import { monthName } from '../../domain/text'
import type { Cents, Month } from '../../domain/types'
import { CategoryIcon, categoryLook } from '../../ui/CategoryIcon'
import { ico, ICO_BAR } from '../../ui/palette'
import type { CategoryChange } from '../categorias/build'

const short = (m: Month) => monthName(m).slice(0, 3).toLowerCase()

function Mudanca({ row }: { row: CategoryChange }) {
  if (row.same) return <Badge variant="secondary" className="text-2xs text-muted-foreground">igual</Badge>
  const up = row.deltaCents > 0, Icon = up ? ArrowUp : ArrowDown
  return (
    <Badge variant="outline" className={cn('gap-0.5 border-transparent text-2xs', up ? 'bg-destructive/15 text-destructive' : 'bg-pos/15 text-pos')}>
      <Icon aria-label={up ? 'subiu' : 'caiu'} />{row.pct === null ? 'novo' : `${Math.round(Math.abs(row.pct) * 100)}%`}
    </Badge>
  )
}

/** Uma linha por categoria (a barra é o mês, o risco é onde ela estava no anterior) e, ao lado, os últimos meses da escolhida. */
export function PorCategoria({ rows, byId, history, month, prevLabel, simples, onOpen, onMonth }: {
  /** da que mais pesou para a que menos pesou */
  rows: CategoryChange[]
  byId: Map<string, PlanCategory>
  /** gasto por categoria nos últimos meses, do mais antigo ao mais novo */
  history: { month: Month; by: Map<string, Cents> }[]
  month: Month
  /** com o que compara, ex.: "novembro até o dia 25" */
  prevLabel: string
  /** modo simples: só a lista, e a linha abre os lançamentos */
  simples: boolean
  onOpen(id: string): void
  /** clicou na barra de um mês: a tela inteira vai para ele */
  onMonth(m: Month): void
}) {
  const [sort, setSort] = useState('gasto')
  const [sel, setSel] = useState<string | null>(null)
  const open = useRef<HTMLDivElement>(null), follow = useRef(false)
  // no celular o detalhe fica dentro da lista, e a linha muda de lugar com o mês: a tela vai junto
  useEffect(() => { if (follow.current) { follow.current = false; open.current?.scrollIntoView({ block: 'nearest' }) } }, [month])
  if (!rows.length && !sel) return <Card className="p-4 text-xs text-muted-foreground">Nenhum gasto neste mês.</Card>

  // sem gasto neste mês nem no anterior ela sai das linhas; escolhida, continua na tela com zero
  const missing: CategoryChange | null = sel && !rows.some(r => r.id === sel) ? { id: sel, cents: 0, prevCents: 0, deltaCents: 0, pct: null, same: true } : null
  const ordered = simples ? rows.filter(r => r.cents > 0) : sort === 'gasto' ? rows : [...rows].sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents))
  const list = missing ? [...ordered, missing] : ordered
  const max = Math.max(1, ...rows.map(r => (simples ? r.cents : Math.max(r.cents, r.prevCents))))
  const total = rows.reduce((s, r) => s + r.cents, 0)
  const cat = (r: CategoryChange) => byId.get(r.id) ?? null
  const name = (r: CategoryChange) => cat(r)?.name ?? 'Sem categoria'
  const chosen = missing ?? rows.find(r => r.id === sel) ?? null
  const shown = chosen ?? rows[0] // ao lado sempre tem uma; no celular só a que a pessoa tocar

  const detail = (r: CategoryChange): ReactNode => {
    const bars = history.map(h => ({ month: h.month, cents: h.by.get(r.id) ?? 0 })), top = Math.max(1, ...bars.map(b => b.cents))
    return (
      <div className="flex flex-col gap-3" style={ico(categoryLook(cat(r)).color)}>
        <div role="group" aria-label={`${name(r)} por mês`} className="flex h-32 items-end gap-2">
          {bars.map(b => (
            <Button key={b.month} variant="ghost" aria-pressed={b.month === month} aria-label={`${monthName(b.month)}: ${formatBRL(b.cents)}`} title={`${monthName(b.month)}: ${formatBRL(b.cents)}`}
              onClick={() => { if (b.month === month) return; setSel(r.id); follow.current = true; onMonth(b.month) }}
              className="group flex h-full min-w-0 flex-1 flex-col items-center gap-1 p-0 font-normal">
              <div className="flex min-h-0 w-full flex-1 items-end">
                <div className={cn('w-full rounded-t-sm', b.month === month ? 'bg-(--ico) light:bg-[color-mix(in_oklab,var(--ico)_58%,#000)]' : 'bg-muted-foreground/30 group-hover:bg-muted-foreground/60')} style={{ height: `${Math.max(2, (b.cents / top) * 100)}%` }} />
              </div>
              <span className={cn('text-2xs', b.month === month ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{short(b.month)}</span>
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-1.5 border-t pt-3 text-xs">
          <div className="flex justify-between gap-2"><span className="text-muted-foreground first-letter:uppercase">{prevLabel}</span><Money cents={r.prevCents} /></div>
          <div className="flex justify-between gap-2"><span className="text-muted-foreground">Diferença</span>
            {r.same ? <span className="text-muted-foreground">quase nada</span> : <Money cents={r.deltaCents} sign={r.deltaCents > 0 ? '+' : '−'} tone={r.deltaCents > 0 ? 'destructive' : 'pos'} />}</div>
        </div>
        <Button variant="outline" size="sm" className="w-full" onClick={() => onOpen(r.id)}>Ver lançamentos<ChevronRight aria-hidden /></Button>
      </div>
    )
  }

  const row = (r: CategoryChange) => (
    <div key={r.id}>
      <Button variant="ghost" aria-pressed={simples ? undefined : r === chosen} onClick={() => (simples ? onOpen(r.id) : setSel(s => (s === r.id ? null : r.id)))}
        className={cn('grid h-auto w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-2 py-2 font-normal',
          simples ? '@xl:grid-cols-[2rem_8rem_minmax(0,1fr)_6rem]' : '@xl:grid-cols-[2rem_8rem_minmax(0,1fr)_6rem_4.5rem]',
          !simples && r === shown && 'lg:bg-muted/60', r === chosen && 'bg-muted/60')}>
        <CategoryIcon category={cat(r)} />
        <span className="truncate text-left text-sm">{name(r)}</span>
        <span className="relative col-span-2 col-start-2 row-start-2 @xl:col-span-1 @xl:col-start-3 @xl:row-start-1" style={ico(categoryLook(cat(r)).color)} aria-hidden>
          <Progress value={(r.cents / max) * 100} className={ICO_BAR} />
          {!simples && <span className="absolute -inset-y-1 -ml-px w-0.5 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${Math.min(99.7, (r.prevCents / max) * 100)}%` }} />}
        </span>
        <span className="col-start-3 row-start-1 text-right text-sm @xl:col-start-4"><Money cents={r.cents} /></span>
        {!simples && <span className="col-span-2 col-start-2 row-start-3 flex items-center justify-between gap-2 @xl:col-span-1 @xl:col-start-5 @xl:row-start-1 @xl:justify-end">
          <span className="text-xs text-muted-foreground @xl:hidden">antes <Money cents={r.prevCents} /></span><Mudanca row={r} />
        </span>}
      </Button>
      {!simples && r === chosen && <div ref={open} className="px-2 pt-2 pb-4 lg:hidden">{detail(r)}</div>}
    </div>
  )

  return (
    <div className={cn('grid items-start gap-4', !simples && 'lg:grid-cols-3')}>
      <Card className={cn('@container min-w-0 gap-3 p-4', !simples && 'lg:col-span-2')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Pra onde foi o dinheiro</h2>
          {!simples && <Tabs value={sort} onValueChange={setSort}><TabsList aria-label="Ordenar por"><TabsTrigger value="gasto">Maior gasto</TabsTrigger><TabsTrigger value="mudou">O que mais mudou</TabsTrigger></TabsList></Tabs>}
        </div>
        {!simples && <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-muted-foreground" aria-hidden />{monthName(month).toLowerCase()}</span>
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 rounded-full bg-foreground" aria-hidden />{prevLabel}</span>
        </div>}
        <div className="-mx-2 flex flex-col">{list.map(row)}</div>
      </Card>
      {!simples && <Card className="min-w-0 gap-3 p-4 max-lg:hidden lg:sticky lg:top-0" aria-live="polite">
        <div className="flex items-center gap-3">
          <CategoryIcon category={cat(shown)} />
          <div className="min-w-0"><h2 className="truncate text-sm font-semibold">{name(shown)}</h2><p className="text-xs text-muted-foreground">{total ? Math.round((shown.cents / total) * 100) : 0}% do que você gastou</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2"><Money cents={shown.cents} className="text-kpi font-semibold" /><Mudanca row={shown} /></div>
        {detail(shown)}
      </Card>}
    </div>
  )
}
