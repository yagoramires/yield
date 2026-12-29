import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { PlanCategory } from '../../domain/categoriaPlano'
import { formatBRL } from '../../domain/money'
import { brDay, monthName } from '../../domain/text'
import type { Cents, ISODate, Month } from '../../domain/types'
import { categoryLook, IconGlyph } from '../../ui/CategoryIcon'
import { mediaMensal, parteDoTotal, type CategoryChange } from '../categorias/build'

const short = (m: Month) => monthName(m).slice(0, 3).toLowerCase()
const LINHAS = 5

/** Lista das categorias e, ao lado, a escolhida (meses e maiores compras); no celular ela abre embaixo da linha. */
export function PorCategoria({ rows, byId, history, month, thisMonth, prevLabel, simples, compras, onOpen, onMonth }: {
  /** da que mais pesou para a que menos pesou */
  rows: CategoryChange[]
  byId: Map<string, PlanCategory>
  /** gasto por categoria nos últimos meses, do mais antigo ao mais novo */
  history: { month: Month; by: Map<string, Cents> }[]
  month: Month
  /** o mês de hoje, ainda aberto: fica fora da média */
  thisMonth: Month
  /** com o que compara, ex.: "novembro até o dia 25" */
  prevLabel: string
  /** modo simples: só a lista, e a linha abre os lançamentos */
  simples: boolean
  /** as maiores compras do mês na categoria, da maior para a menor */
  compras(id: string): { id: string; date: ISODate; name: string; cents: Cents }[]
  onOpen(id: string): void
  /** clicou na barra de um mês: a tela inteira vai para ele */
  onMonth(m: Month): void
}) {
  const celular = useIsMobile()
  const [sort, setSort] = useState('gasto')
  const [sel, setSel] = useState<string | null>(null)
  const [todas, setTodas] = useState(false)
  const open = useRef<HTMLDivElement>(null), follow = useRef(false)
  // no celular a linha muda de lugar com o mês: a tela vai junto
  useEffect(() => { if (follow.current) { follow.current = false; open.current?.scrollIntoView({ block: 'nearest' }) } }, [month])
  if (!rows.length && !sel) return <Card className="text-sm text-muted-foreground">Nenhum gasto neste mês.</Card>

  // sem gasto neste mês nem no anterior ela sai das linhas; escolhida, continua na tela com zero
  const missing: CategoryChange | null = sel && !rows.some(r => r.id === sel) ? { id: sel, cents: 0, prevCents: 0, deltaCents: 0, same: true } : null
  const mudou = !simples && sort === 'mudou'
  const ordered = simples ? rows.filter(r => r.cents > 0) : mudou ? [...rows].sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents)) : rows
  const list = missing ? [...ordered, missing] : ordered
  // no computador sempre há uma aberta; no celular começa tudo fechado
  const chosen = simples ? null : list.find(r => r.id === sel) ?? (celular ? null : list[0])
  const shown = todas ? list : list.filter((r, i) => i < LINHAS || r === chosen)
  const total = rows.reduce((s, r) => s + r.cents, 0), maior = rows[0]
  const cat = (id: string) => byId.get(id) ?? null
  const name = (id: string) => cat(id)?.name ?? 'Sem categoria'

  const detail = (r: CategoryChange) => {
    const bars = history.map(h => ({ month: h.month, cents: h.by.get(r.id) ?? 0 })), top = Math.max(1, ...bars.map(b => b.cents))
    const media = mediaMensal(history, r.id, thisMonth), maiores = compras(r.id).slice(0, 3)
    return (
      <div ref={open} role="region" aria-label={name(r.id)} aria-live={celular ? undefined : 'polite'} className={cn('flex min-w-0 flex-col gap-4', celular ? 'px-3 pt-3 pb-5' : 'border-l pl-6')}>
        <div className="flex flex-col gap-1.5">
          {!celular && <div><div className="text-sm text-muted-foreground">{name(r.id)}</div><Money cents={r.cents} className="text-titulo font-semibold" /></div>}
          <p className="text-sm text-muted-foreground">
            {r.same ? <><Badge variant="secondary">quase igual</Badge> a {prevLabel}</> : <>
              <Badge variant="secondary" className={r.deltaCents > 0 ? 'bg-destructive/10 text-destructive' : 'bg-pos/10 text-pos'}><Money cents={Math.abs(r.deltaCents)} /> a {r.deltaCents > 0 ? 'mais' : 'menos'}</Badge> que {prevLabel}</>}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted-foreground">Mês a mês{media > 0 && <>, média de <Money cents={media} /></>}</h3>
          <div role="group" aria-label={`${name(r.id)} por mês`} className="flex h-28 items-end gap-1 lg:gap-2">
            {bars.map(b => (
              <Button key={b.month} variant="ghost" aria-pressed={b.month === month} aria-label={`${monthName(b.month)}: ${formatBRL(b.cents)}`} title={`${monthName(b.month)}: ${formatBRL(b.cents)}`}
                onClick={() => { if (b.month === month) return; setSel(r.id); follow.current = celular; onMonth(b.month) }}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-none p-0 font-normal hover:bg-transparent dark:hover:bg-transparent">
                <div className="flex min-h-0 w-full flex-1 items-end">
                  <div className={cn('w-full bg-primary', b.month !== month && 'opacity-30 group-hover:opacity-60')} style={{ height: `${Math.max(2, (b.cents / top) * 100)}%` }} />
                </div>
                <span className={cn('text-2xs', b.month === month ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{short(b.month)[0]}<span className="md:max-lg:hidden">{short(b.month).slice(1)}</span></span>
              </Button>
            ))}
          </div>
        </div>
        {maiores.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold text-muted-foreground">Maiores compras</h3>
            <ul className="text-sm">
              {maiores.map(t => (
                <li key={t.id} className="flex items-baseline gap-3 py-1.5">
                  <span className="shrink-0 text-muted-foreground tabular-nums">{brDay(t.date)}</span>
                  <span className="min-w-0 flex-1 truncate" title={t.name}>{t.name}</span>
                  <Money cents={t.cents} plain className="font-semibold" />
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button variant="link" className="h-auto self-start p-0" onClick={() => onOpen(r.id)}>Ver lançamentos</Button>
      </div>
    )
  }

  const row = (r: CategoryChange) => {
    const aberta = r === chosen, Seta = aberta ? ChevronDown : ChevronRight
    return (
      <li key={r.id}>
        <Button variant="ghost" {...(simples ? {} : celular ? { 'aria-expanded': aberta } : { 'aria-pressed': aberta })}
          onClick={() => (simples ? onOpen(r.id) : setSel(celular && aberta ? null : r.id))}
          className={cn('h-auto w-full justify-start gap-3.5 rounded-2xl px-3 py-1.5 font-normal [--ring:var(--foreground)]', aberta && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
          <IconGlyph name={categoryLook(cat(r.id)).icon} color="var(--tom-azul, var(--primary))" />
          <span className="min-w-0 flex-1 truncate text-left">{name(r.id)}</span>
          {!mudou ? <Money cents={r.cents} plain className="font-semibold" />
            : r.same ? <span className="text-muted-foreground">quase igual</span>
              : <Money cents={r.deltaCents} plain sign={r.deltaCents > 0 ? '+' : '−'} tone={r.deltaCents > 0 ? 'destructive' : 'pos'} className="font-semibold" />}
          {(celular || simples) && <Seta className="text-muted-foreground" aria-hidden />}
        </Button>
        {celular && aberta && detail(r)}
      </li>
    )
  }

  return (
    <Card className="min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-base font-semibold">Pra onde foi o dinheiro</h2>
        {!simples && <Tabs value={sort} onValueChange={setSort}><TabsList aria-label="Ordenar por"><TabsTrigger value="gasto">Maior gasto</TabsTrigger><TabsTrigger value="mudou">O que mais mudou</TabsTrigger></TabsList></Tabs>}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-kpi font-semibold">{total > 0 ? `${parteDoTotal(maior.cents, total)} ${cat(maior.id) ? `foi em ${name(maior.id)}` : 'está sem categoria'}` : 'Nenhum gasto neste mês'}</p>
        {total > 0 && <p className="text-sm text-muted-foreground">
          <Money cents={maior.cents} /> de <Money cents={total} />, {maior.same ? <>quase igual a {prevLabel}</> : <>e <Money cents={Math.abs(maior.deltaCents)} /> a {maior.deltaCents > 0 ? 'mais' : 'menos'} que em {prevLabel}</>}.
        </p>}
      </div>
      <div className={cn(chosen && !celular && 'grid grid-cols-2 gap-6')}>
        <div className="-mx-3 flex min-w-0 flex-col items-start gap-1 md:mr-0">
          <ul className="w-full">{shown.map(row)}</ul>
          {list.length > LINHAS && (todas || shown.length < list.length) && (
            <Button variant="link" size="sm" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver mais ${list.length - shown.length}`}</Button>)}
        </div>
        {!celular && chosen && detail(chosen)}
      </div>
    </Card>
  )
}
