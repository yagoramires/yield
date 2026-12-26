import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { LetterGlyph } from '@/ui/CategoryIcon'

/** Card principal da tela: o número grande, uma frase que explica (com a cor no que importa) e um visual ao lado. */
export function HeroCard({ label, value, children, side, className }: {
  /** o que é o número, ex.: "Em dezembro você gastou" */
  label: ReactNode
  /** o número (use <Money/> para dinheiro) */
  value: ReactNode
  /** a frase embaixo do número */
  children?: ReactNode
  /** mini gráfico ou lista curta à direita (embaixo no celular) */
  side?: ReactNode
  /** classes extras do card */
  className?: string
}) {
  return (
    <Card className={cn('min-w-0 flex-col gap-4 p-5 sm:flex-row sm:flex-wrap sm:items-center', className)}>
      {/* nunca mais estreito que o número: sem espaço, o visual desce em vez de ficar por cima */}
      <div className="min-w-0 flex-1 sm:min-w-min">
        <p className="text-sm text-muted-foreground">{label}</p>
        <div className="mt-1 font-mono text-3xl font-bold tracking-tight whitespace-nowrap tabular-nums sm:text-4xl">{value}</div>
        {children && <p className="mt-2 text-xs text-muted-foreground">{children}</p>}
      </div>
      {side}
    </Card>
  )
}

/** Lista curta para o lado do HeroCard: letra colorida, nome, detalhe e valor. */
export function HeroList({ title, items }: { title: string; items: { key: string; name: string; detail?: string; value: ReactNode }[] }) {
  if (!items.length) return null
  return (
    <div className="flex w-full shrink-0 flex-col gap-2 sm:w-64">
      <p className="text-2xs text-muted-foreground">{title}</p>
      {items.map(i => (
        <div key={i.key} className="flex items-center gap-2 text-xs">
          <LetterGlyph name={i.name} size={24} />
          <span className="min-w-0 flex-1 truncate text-foreground">{i.name}{i.detail && <span className="text-muted-foreground"> · {i.detail}</span>}</span>
          <span className="shrink-0">{i.value}</span>
        </div>
      ))}
    </div>
  )
}
