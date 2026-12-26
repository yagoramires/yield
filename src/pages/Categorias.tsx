import { CreditCard, Plus, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { PLAN_KINDS, type PlanCategory } from '../domain/categoriaPlano'
import { fold } from '../domain/gastos'
import { useData } from '../state/DataProvider'
import { CategoryIcon } from '../ui/CategoryIcon'
import { CategoriaPanel } from './categorias/CategoriaPanel'
import { validateCategoryName } from './categorias/build'
import { useCats } from './lancamentos/cats'
import { errText, plural } from '../domain/text'
import { useViewMode } from '../ui/mode'

const KIND_LABEL = { entrada: 'Entrada', fixo: 'fixo', variavel: 'variável', guardado: 'Guardado', fora: 'Fora do plano' } as const

export function Categorias(_: { onOpenLancamentos(): void }) {
  const { api, reload, gastos: { data, categorize: cat } } = useData()
  const { kindOf } = useCats()
  const simples = useViewMode() === 'simples'
  const [selected, setSelected] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  const counts = new Map<string, number>()
  for (const t of data.txns) { const id = cat(t)?.id; if (id) counts.set(id, (counts.get(id) ?? 0) + 1) }
  const subsOf = (id: string) => data.categories.filter(c => c.parentId === id)
  const rulesOf = (ids: string[]) => data.rules.filter(r => ids.includes(r.categoryId))
  const family = (c: PlanCategory) => [c.id, ...subsOf(c.id).map(s => s.id)]
  const match = (c: PlanCategory) => !q.trim() || [c, ...subsOf(c.id)].some(x => fold(x.name).includes(fold(q))) || rulesOf(family(c)).some(r => r.pattern.includes(fold(q)))
  const order = (k: string) => PLAN_KINDS.findIndex(p => p.value === k)
  const tops = data.categories.filter(c => !c.parentId)
  const spending = tops.filter(c => ['fixo', 'variavel'].includes(kindOf(c))).sort((a, b) => order(kindOf(a)) - order(kindOf(b)))
  const outside = tops.filter(c => !['fixo', 'variavel'].includes(kindOf(c)))
  const current = data.categories.find(c => c.id === selected && !c.parentId) ?? spending[0] ?? tops[0]
  const subCount = data.categories.filter(c => c.parentId).length
  // fixa a escolhida: mudar o plano dela a tira da lista de gasto e o painel não deve pular para outra
  useEffect(() => { if (!selected && current) setSelected(current.id) }, [selected, current])

  const choose = (id: string) => {
    setSelected(id)
    if (window.matchMedia('(max-width: 1023px)').matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const create = async () => {
    try {
      const id = await api.gastosRepo.saveCategory(validateCategoryName(creating ?? '', data.categories), true)
      await reload(); setCreating(null); setError(null); setSelected(id)
    } catch (e) { setError(`Não foi possível criar a categoria: ${errText(e)}`) }
  }

  const item = (c: PlanCategory) => {
    const k = kindOf(c)
    const nSubs = subsOf(c.id).length, nRules = rulesOf(family(c)).length
    const spend = k === 'fixo' || k === 'variavel'
    return (
      <Button key={c.id} variant="ghost" aria-current={c.id === current?.id ? 'true' : undefined} onClick={() => choose(c.id)}
        className={cn('h-auto w-full justify-start gap-3 rounded-lg px-2.5 py-2 text-left font-normal', c.id === current?.id && 'bg-primary/15 hover:bg-primary/15 dark:hover:bg-primary/15')}>
        <CategoryIcon category={c} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{c.name}</span>
          {!(simples && spend) && <span className="block truncate text-xs text-muted-foreground">{spend ? `${plural(nSubs, 'subcategoria', 'subcategorias')} · ${plural(nRules, 'regra', 'regras')}` : KIND_LABEL[k]}</span>}
        </span>
        {!simples && spend && <Badge variant="outline" className={cn('text-2xs font-normal', k === 'fixo' ? 'text-primary' : 'text-s-duvida')}>{KIND_LABEL[k]}</Badge>}
      </Button>
    )
  }

  return (
    <div className="flex flex-col lg:h-full">
      <PageHeader title="Categorias" subtitle={simples ? plural(spending.length, 'categoria de gasto', 'categorias de gasto') : `${plural(spending.length, 'categoria de gasto', 'categorias de gasto')} · ${plural(subCount, 'subcategoria', 'subcategorias')} · ${plural(data.rules.length, 'regra', 'regras')}`}
        actions={<Button size="sm" onClick={() => { setCreating(''); setError(null) }}><Plus aria-hidden /><span className="max-sm:sr-only">Nova categoria</span></Button>} />
      {/* lista longa ao lado do painel: a altura é a da tela e cada lado rola sozinho */}
      <div className="grid items-stretch gap-4 lg:min-h-96 lg:flex-1 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:grid-rows-1">
        <Card className="h-full min-w-0 gap-1 p-3">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input placeholder="Buscar categoria ou regra" aria-label="Buscar categoria ou regra" value={q} onChange={e => setQ(e.target.value)} className="pl-8" />
          </div>
          <ScrollArea className="min-h-0 flex-1"><div className="flex flex-col gap-1">
          {spending.filter(match).map(item)}
          {!simples && !q.trim() && (
            <div className="flex items-center gap-3 px-2.5 py-2" title="Parcelas é um grupo automático: cada compra parcelada vira uma linha no plano">
              <span className="flex size-7 items-center justify-center rounded-full bg-muted" aria-hidden><CreditCard className="size-3.5 text-muted-foreground" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">Parcelas</span><span className="block truncate text-xs text-muted-foreground">uma por compra parcelada · automático</span></span>
              <Badge variant="outline" className="text-2xs font-normal text-primary">fixo</Badge>
            </div>
          )}
          {outside.filter(match).length > 0 && <p className="mt-3 px-2.5 text-xs text-muted-foreground">Fora dos gastos</p>}
          {outside.filter(match).map(item)}
          </div></ScrollArea>
        </Card>
        <div ref={panel} className="h-full min-w-0 scroll-mt-4">
          {current && <CategoriaPanel key={current.id} category={current} counts={counts} onDeleted={() => setSelected(null)} />}
        </div>
      </div>

      <Dialog open={creating !== null} onOpenChange={o => { if (!o) setCreating(null) }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Nova categoria</DialogTitle></DialogHeader>
          <Input autoFocus placeholder="Nome" aria-label="Nome da categoria" value={creating ?? ''} onChange={e => setCreating(e.target.value)} onKeyDown={e => e.key === 'Enter' && void create()} />
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(null)}>Cancelar</Button>
            <Button onClick={() => void create()}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
