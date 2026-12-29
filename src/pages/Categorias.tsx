import { ChevronDown, ChevronRight, CreditCard, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { PlanCategory } from '../domain/categoriaPlano'
import { fold } from '../domain/gastos'
import { useData } from '../state/DataProvider'
import { CategoryIcon, Glyph } from '../ui/CategoryIcon'
import { CategoriaPanel } from './categorias/CategoriaPanel'
import { TINT } from '../ui/palette'
import { validateCategoryName } from './categorias/build'
import { useCats } from './lancamentos/cats'
import { errText, plural } from '../domain/text'
import { useViewMode } from '../ui/mode'

const GRUPOS = [['Custos fixos', ['fixo']], ['Custos variáveis', ['variavel']], ['Guardado', ['guardado']], ['Entradas e fora do plano', ['entrada', 'fora']]] as const

export function Categorias(_: { onOpenLancamentos(): void }) {
  const { api, reload, gastos: { data, categorize: cat } } = useData()
  const { kindOf } = useCats()
  const simples = useViewMode() === 'simples'
  const [selected, setSelected] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const celular = useIsMobile()

  const counts = new Map<string, number>()
  for (const t of data.txns) { const id = cat(t)?.id; if (id) counts.set(id, (counts.get(id) ?? 0) + 1) }
  const subsOf = (id: string) => data.categories.filter(c => c.parentId === id)
  const rulesOf = (ids: string[]) => data.rules.filter(r => ids.includes(r.categoryId))
  const family = (c: PlanCategory) => [c.id, ...subsOf(c.id).map(s => s.id)]
  const match = (c: PlanCategory) => !q.trim() || [c, ...subsOf(c.id)].some(x => fold(x.name).includes(fold(q))) || rulesOf(family(c)).some(r => r.pattern.includes(fold(q)))
  const tops = data.categories.filter(c => !c.parentId)
  const grupos = GRUPOS.map(([title, kinds]) => ({ title, list: tops.filter(c => (kinds as readonly string[]).includes(kindOf(c))) }))
  const spending = [...grupos[0].list, ...grupos[1].list]
  // no celular o painel abre embaixo da linha tocada; no computador há sempre uma escolhida ao lado
  const current = data.categories.find(c => c.id === selected && !c.parentId) ?? (celular ? undefined : spending[0] ?? tops[0])
  const subCount = data.categories.filter(c => c.parentId).length
  // fixa a escolhida: mudar o plano dela a leva para outro grupo e o painel não deve pular para outra
  useEffect(() => { if (!selected && current) setSelected(current.id) }, [selected, current])

  const create = async () => {
    try {
      const id = await api.gastosRepo.saveCategory(validateCategoryName(creating ?? '', data.categories), true)
      await reload(); setCreating(null); setError(null); setSelected(id)
    } catch (e) { setError(`Não foi possível criar a categoria: ${errText(e)}`) }
  }

  const painel = (c: PlanCategory) => <CategoriaPanel key={c.id} category={c} counts={counts} onDeleted={() => setSelected(null)} />
  const item = (c: PlanCategory) => {
    const nSubs = subsOf(c.id).length, nRules = rulesOf(family(c)).length
    const aberta = c.id === current?.id
    const Seta = celular && aberta ? ChevronDown : ChevronRight
    return (
      <div key={c.id}>
        <Button variant="ghost" aria-current={!celular && aberta ? 'true' : undefined} aria-expanded={celular ? aberta : undefined} onClick={() => setSelected(celular && aberta ? null : c.id)}
          className={cn('-mx-3 h-auto w-[calc(100%+1.5rem)] justify-start gap-3.5 rounded-2xl px-3 py-2.5 text-left font-normal', aberta && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
          <CategoryIcon category={c} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">{c.name}</span>
            {!simples && <span className="block truncate text-xs text-muted-foreground">{[nSubs && plural(nSubs, 'subcategoria', 'subcategorias'), nRules ? plural(nRules, 'regra', 'regras') : !nSubs && 'sem regras'].filter(Boolean).join(', ')}</span>}
          </span>
          <Seta className="text-muted-foreground" aria-hidden />
        </Button>
        {celular && aberta && <div className="pt-3 pb-5">{painel(c)}</div>}
      </div>
    )
  }

  return (
    <>
      <PageHeader title="Categorias" subtitle={simples ? plural(spending.length, 'categoria de gasto', 'categorias de gasto') : `${plural(spending.length, 'categoria de gasto', 'categorias de gasto')}, ${plural(subCount, 'subcategoria', 'subcategorias')} e ${plural(data.rules.length, 'regra', 'regras')}.`}
        actions={<Button onClick={() => { setCreating(''); setError(null) }}><Plus aria-hidden />Nova categoria</Button>} />
      <div className="grid items-start gap-4.5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
        <div className="flex min-w-0 flex-col gap-4.5 md:gap-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input placeholder="Buscar categoria ou regra" aria-label="Buscar categoria ou regra" value={q} onChange={e => setQ(e.target.value)} className="pl-10" />
          </div>
          {grupos.map(({ title, list }, i) => {
            const found = list.filter(match), parcelas = i === 0 && !simples && !q.trim()
            return (found.length > 0 || parcelas) && (
              <Card key={title} className="gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-base font-semibold">{title}</h2>
                  <span className="text-xs text-muted-foreground">{found.length}</span>
                </div>
                <div>
                  {found.map(item)}
                  {parcelas && (
                    <div className="flex items-center gap-3.5 py-2.5" title="Parcelas é um grupo automático: cada compra parcelada vira uma linha no plano">
                      <Glyph color={TINT.cinza}><CreditCard className="size-4.5" strokeWidth={1.9} /></Glyph>
                      <span className="min-w-0"><span className="block text-sm font-semibold">Parcelas</span><span className="block truncate text-xs text-muted-foreground">uma por compra parcelada, automático</span></span>
                    </div>
                  )}
                </div>
              </Card>
            )
          })}
          {!tops.some(match) && <p className="text-sm text-muted-foreground">Nada encontrado com "{q.trim()}".</p>}
        </div>
        {!celular && current && <Card className="min-w-0 md:sticky md:top-6 md:max-h-[calc(100svh-3rem)] md:overflow-y-auto">{painel(current)}</Card>}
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
    </>
  )
}
