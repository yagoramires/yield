import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { categoryPath, planKindOf, asSpending, type PlanCategory } from '../../domain/categoriaPlano'
import type { Category, Txn } from '../../domain/records'
import { useData } from '../../state/DataProvider'

/** Categorias com Categoria › Sub e o plano; `spendCat` é o categorize em que Guardado e Fora do plano não contam como gasto. */
export function useCats() {
  const { gastos: { data, categorize } } = useData()
  return useMemo(() => {
    const byId = new Map<string, PlanCategory>(data.categories.map(c => [c.id, c]))
    const adjusted = asSpending(data.categories)
    const spendCat = (t: Txn): Category | null => { const c = categorize(t); return c ? adjusted.get(c.id) ?? c : null }
    const kindOf = (c: PlanCategory) => planKindOf(c, byId)
    const label = (c: PlanCategory | null) => { if (!c) return 'Sem categoria'; const p = categoryPath(c, byId); return p.parent ? `${p.parent} › ${p.name}` : p.name }
    return { byId, spendCat, kindOf, label }
  }, [data.categories, categorize])
}

/** Pill "Categoria › Sub" (a de cima em destaque). `fallbackSub` dá nome à sub quando a categoria não tem ("Entre contas suas"). */
export function CategoryPill({ category, byId, fallbackSub, className }: { category: PlanCategory | null; byId: Map<string, PlanCategory>; fallbackSub?: string; className?: string }) {
  if (!category) return <Badge variant="outline" className={cn('border-s-duvida/40 font-normal text-s-duvida', className)}>Sem categoria</Badge>
  const p = categoryPath(category, byId)
  const [top, sub] = p.parent ? [p.parent, p.name] : [p.name, fallbackSub]
  return (
    <Badge variant="secondary" className={cn('max-w-full gap-1 truncate font-normal', className)}>
      <span className="font-medium text-foreground">{top}</span>
      {sub && <><span className="text-muted-foreground" aria-hidden>›</span><span className="truncate text-muted-foreground">{sub}</span></>}
    </Badge>
  )
}
