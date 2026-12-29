import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Totais da tela lado a lado num card só, separados por uma linha; até o tablet, dois por fileira: em quatro colunas estreitas o dinheiro saía cortado. */
export function Faixa({ items, className }: {
  items: { /** ex.: "Entrou" */ label: ReactNode; /** use <Money/> para dinheiro */ value: ReactNode; /** apoio embaixo do valor */ sub?: ReactNode }[]
  className?: string
}) {
  return (
    <Card className={cn('grid grid-cols-2 gap-x-0 gap-y-4.5 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none', className)}>
      {items.map((i, k) => (
        <div key={k} className="min-w-0 border-l pl-4 max-lg:odd:border-l-0 max-lg:odd:pl-0 max-lg:odd:pr-3 max-lg:last:odd:col-span-2 lg:px-6 lg:first:border-l-0 lg:first:pl-0 lg:last:pr-0">
          <div className="truncate text-xs text-muted-foreground">{i.label}</div>
          <div className="cifra-m mt-0.5 truncate font-mono text-lg font-semibold tracking-tight tabular-nums sm:text-kpi">{i.value}</div>
          {i.sub && <div className="mt-0.5 text-xs text-muted-foreground">{i.sub}</div>}
        </div>
      ))}
    </Card>
  )
}
