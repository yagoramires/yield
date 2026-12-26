import { ArrowDown, ArrowUp } from 'lucide-react'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useIsMobile } from '@/hooks/use-mobile'
import type { PlanCategory } from '../../domain/categoriaPlano'
import { formatBRL } from '../../domain/money'
import { treemap, type CategoryChange } from '../categorias/build'

const MIN_SHARE = 0.01 // menos de 1% do gasto vira um risco sem nome

/** Quanto mais mudou, mais forte a cor; quase igual fica cinza. */
const heat = (r: CategoryChange) => r.same ? 'var(--muted)'
  : `color-mix(in oklab, var(--${r.deltaCents > 0 ? 'destructive' : 'pos'}) ${Math.round(16 + Math.min(1, Math.abs(r.pct ?? 1)) * 30)}%, var(--card))`

/** O gasto do mês em blocos: o tamanho é quanto gastou, a cor diz se subiu ou caiu contra o mês anterior. */
export function Mapa({ rows, byId, prevName, onOpen }: { rows: CategoryChange[]; byId: Map<string, PlanCategory>; prevName: string; onOpen(id: string): void }) {
  // medidas aproximadas da área do mapa: decidem a proporção dos blocos e o que cabe na altura de cada um
  const [w, h] = useIsMobile() ? [300, 384] : [600, 288]
  const total = rows.reduce((s, r) => s + r.cents, 0)
  const name = (r: CategoryChange) => byId.get(r.id)?.name ?? 'Sem categoria'
  const big = rows.filter(r => r.cents > total * MIN_SHARE), small = rows.filter(r => r.cents > 0 && !big.includes(r))
  if (big.length < 2) return null // um bloco só não compara nada

  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold">Mapa do mês</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>tamanho = quanto gastou</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-destructive" aria-hidden />subiu</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-pos" aria-hidden />caiu</span>
        </div>
      </div>
      <div className="relative -m-0.5 h-96 md:h-72">
        {treemap(big, r => r.cents, 0, 0, w, h).map(({ item: r, ...t }) => {
          const Icon = r.deltaCents > 0 ? ArrowUp : ArrowDown
          const change = r.same ? 'igual' : r.pct === null ? 'novo' : `${Math.round(Math.abs(r.pct) * 100)}%`
          return (
            <div key={r.id} className="@container absolute p-0.5" style={{ left: `${(t.x / w) * 100}%`, top: `${(t.y / h) * 100}%`, width: `${(t.w / w) * 100}%`, height: `${(t.h / h) * 100}%` }}>
              <Button variant="ghost" onClick={() => onOpen(r.id)} style={{ background: heat(r) }} title={`${name(r)}: ${formatBRL(r.cents)} · ${prevName}: ${formatBRL(r.prevCents)}`}
                aria-label={`${name(r)}: ${formatBRL(r.cents)}, ${r.same ? 'igual' : `${r.deltaCents > 0 ? 'subiu' : 'caiu'} ${formatBRL(Math.abs(r.deltaCents))}`}. Ver lançamentos`}
                className="flex size-full min-w-0 flex-col items-start justify-start gap-0 overflow-hidden rounded-md px-2 py-1.5 text-left text-foreground hover:text-foreground hover:brightness-110">
                <span className="w-full truncate text-xs font-semibold">{name(r)}</span>
                {t.h > 72 && <span className="hidden text-xs font-normal @[5.5rem]:inline"><Money cents={r.cents} /></span>}
                {t.h > 44 && <span className="mt-auto flex items-center gap-0.5 text-xs">{!r.same && <Icon className="size-3" aria-hidden />}{change}</span>}
              </Button>
            </div>
          )
        })}
      </div>
      {small.length > 0 && <p className="text-xs text-muted-foreground">Fora do mapa, com menos de 1% do gasto: {small.map(name).join(', ')}.</p>}
    </Card>
  )
}
