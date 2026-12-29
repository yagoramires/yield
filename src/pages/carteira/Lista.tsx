import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Button } from '@/components/ui/button'
import { ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { formatCents } from '../../domain/money'
import { useData } from '../../state/DataProvider'
import { useViewMode } from '../../ui/mode'
import { notasDaCarteira } from '../aportar/build'
import { fold } from '../../domain/gastos'
import { bySegment, classVar, groupRf, type ClassSummary, type Item } from './build'
import { pct } from './fmt'

const tone = (v: number | null) => (v === null || v === 0 ? 'text-muted-foreground' : v > 0 ? 'text-pos' : 'text-destructive')

/** Busca e ativos agrupados por classe; o título do grupo (total e % do patrimônio) abre o painel da classe e a seta no fim recolhe os ativos. */
export function Lista({ groups, groupOf, selected, dupIds, onItem, onClass }: {
  groups: { c: ClassSummary; items: Item[] }[]; groupOf(i: Item): string | null /* subgrupo dentro da classe (tipo da renda fixa, segmento); null: sem subgrupo */; selected: string | null /* id do item ou 'cls:<chave>' */; dupIds: Set<string>
  onItem(id: string): void; onClass(key: string): void
}) {
  const simples = useViewMode() === 'simples'
  const { data, derived } = useData()
  const notas = useMemo(() => notasDaCarteira(derived.portfolio, data), [derived.portfolio, data])
  const [q, setQ] = useState('')
  const [showClosed, setShowClosed] = useState(false)
  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set())
  const toggle = (k: string, on: boolean) => setRecolhidas(e => { const n = new Set(e); if (on) n.delete(k); else n.add(k); return n })
  const needle = fold(q.trim())
  const shown = groups.map(g => ({ ...g, items: g.items.filter(i => !needle || fold(i.name).includes(needle) || fold(g.c.label).includes(needle)) })).filter(g => g.items.length || !needle)

  // só agrupa quando há mais de um subgrupo; renda fixa na ordem ETF, Tesouro, siglas, Outros; segmentos do maior para o menor
  const subgroups = (cls: string, list: Item[]): { label: string | null; valueCents: number; gainPct: number | null; nodes: Item[] }[] => {
    const tagged = list.map(i => ({ group: groupOf(i), valueCents: i.usd ? null : i.valueCents, gainCents: i.usd ? null : i.gainCents, node: i }))
    if (tagged.some(t => t.group === null) || new Set(tagged.map(t => t.group)).size < 2) return [{ label: null, valueCents: 0, gainPct: null, nodes: list }]
    const named = tagged.map(t => ({ ...t, group: t.group! }))
    return cls === 'renda_fixa' ? groupRf(named) : groupRf(named, bySegment, true)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" placeholder="Buscar" aria-label="Buscar ativo" className="pl-10" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {!shown.length && <p className="py-4 text-sm text-muted-foreground">Nenhum ativo com “{q}”.</p>}
      {shown.map(({ c, items }) => {
        const open = items.filter(i => !i.closed), closed = items.filter(i => i.closed)
        const nota = (i: (typeof items)[number]) => (i.kind === 'bolsa' ? notas.get(i.row.ticker) ?? null : null)
        const row = (i: (typeof items)[number]) => (
          <Button key={i.id} type="button" variant="ghost" onClick={() => onItem(i.id)} aria-current={selected === i.id || undefined}
            className={cn('-mx-3 h-auto min-h-9.5 justify-start gap-2 rounded-2xl px-3 py-2 text-left font-normal', selected === i.id && 'bg-muted text-foreground hover:bg-muted dark:hover:bg-muted', i.closed && 'text-muted-foreground')}>
            <span className="min-w-0 truncate font-semibold">{i.name}</span>
            {nota(i) !== null && <Badge variant="secondary" className="h-5 px-1.5 text-2xs"><span className="sr-only">nota </span>{nota(i)}</Badge>}
            {i.valueCents === null && !i.closed && <Badge variant="outline" className="h-5 border-s-duvida/40 px-1.5 text-2xs text-s-duvida">sem cotação</Badge>}
            {dupIds.has(i.id) && <Badge variant="outline" className="h-5 border-s-duvida/40 px-1.5 text-2xs text-s-duvida">duplicado?</Badge>}
            {i.closed && <Badge variant="secondary" className="h-5 px-1.5 text-2xs">encerrado</Badge>}
            <span className={cn('ml-auto shrink-0 text-xs tabular-nums', tone(i.gainPct))}>{i.gainPct === null ? '—' : `${i.usd ? 'US$ ' : ''}${pct(i.gainPct)}`}</span>
            {i.valueCents !== null && <Money cents={i.valueCents} plain className="min-w-20 shrink-0 text-right font-semibold" />}
          </Button>
        )
        const isOpen = !recolhidas.has(c.key) || !!needle
        return (
          <Collapsible key={c.key} open={isOpen} onOpenChange={on => toggle(c.key, on)} className="mt-3 flex flex-col">
            <div className="flex items-center gap-3">
              <Button type="button" variant="ghost" onClick={() => onClass(c.key)} aria-current={selected === `cls:${c.key}` || undefined}
                className={cn('-mx-3 h-auto min-w-0 flex-1 justify-start gap-2 rounded-2xl px-3 py-1.5 text-left text-xs font-normal', selected === `cls:${c.key}` && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
                <span className="size-2.5 shrink-0 rounded-xs" style={{ background: classVar(c.key) }} aria-hidden />
                <span className="font-semibold text-foreground">{c.label}</span>
                {c.count > 0 && <span className="text-muted-foreground">{Math.round(c.pct * 100)}%</span>}
                <span className="ml-auto text-muted-foreground tabular-nums">{c.count > 0 ? formatCents(c.valueCents) : 'cadastrar'}</span>
              </Button>
              <CollapsibleTrigger asChild disabled={!items.length} className="disabled:invisible">
                <Button type="button" variant="ghost" size="icon-xs" className="-mr-1.5 shrink-0 text-muted-foreground" aria-label={`${isOpen ? 'Recolher' : 'Mostrar'} ${c.label}`}>
                  <ChevronRight className={cn('size-4 transition-transform', isOpen && 'rotate-90')} />
                </Button>
              </CollapsibleTrigger>
            </div>
            <CollapsibleContent className="flex flex-col">
            {simples ? open.map(row) : subgroups(c.key, open).map(g => g.label === null ? g.nodes.map(row) : (
              <div key={g.label} className="flex flex-col">
                <div className="flex items-center gap-2 pt-2 pb-1 text-xs text-muted-foreground">
                  <span className="truncate">{g.label}</span>
                  {/* com um ativo só, o total seria o mesmo da linha de baixo */}
                  {g.nodes.length > 1 && <span className={cn('ml-auto shrink-0 tabular-nums', tone(g.gainPct))}>{g.gainPct === null ? '—' : pct(g.gainPct)}</span>}
                  {g.nodes.length > 1 && <span className="min-w-20 shrink-0 text-right tabular-nums">{formatCents(g.valueCents)}</span>}
                </div>
                {g.nodes.map(row)}
              </div>
            ))}
            <Collapsible open={(!simples && showClosed) || !!needle} onOpenChange={setShowClosed} className="contents">
              <CollapsibleContent className="flex flex-col">{closed.map(row)}</CollapsibleContent>
              {!simples && closed.length > 0 && !needle && (
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" className="h-auto justify-start px-0 py-1.5 text-left text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent">
                    {showClosed ? 'Esconder encerrados' : `Ver encerrados (${closed.length})`}
                  </Button>
                </CollapsibleTrigger>
              )}
            </Collapsible>
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </div>
  )
}
