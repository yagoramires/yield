import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** O número grande da tela, com o "R$" menor. */
export const HERO_NUMBER = 'cifra-g font-mono text-4xl leading-tight font-semibold tracking-tight tabular-nums sm:text-heroi'

/** Card principal da tela, na cor do tema: o número grande, uma frase que explica e um visual ao lado. */
export function HeroCard({ label, value, children, side, foot, className }: {
  /** o que é o número, ex.: "Em dezembro você gastou" */
  label: ReactNode
  /** o número (use <Money/> para dinheiro) */
  value: ReactNode
  /** a frase embaixo do número */
  children?: ReactNode
  /** contas ou lista curta à direita (embaixo no celular) */
  side?: ReactNode
  /** embaixo de tudo, na largura toda (ex.: barra do ritmo) */
  foot?: ReactNode
  /** classes extras do card */
  className?: string
}) {
  return (
    <Card data-bloco className={cn('min-w-0 gap-6 bg-bloco p-5 shadow-none sm:px-7 sm:py-6.5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        {/* nunca mais estreito que o número: sem espaço, o visual desce em vez de ficar por cima */}
        <div className="min-w-0 max-sm:w-full sm:min-w-min sm:flex-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <div className={cn('mt-1.5 whitespace-nowrap', HERO_NUMBER)}>{value}</div>
          {children && <p className="mt-2.5 text-sm text-muted-foreground">{children}</p>}
        </div>
        {side}
      </div>
      {foot}
    </Card>
  )
}

/** Contas curtas ao lado do número: nome à esquerda, valor à direita. */
export function HeroLinhas({ items, className }: { items: { label: ReactNode; value: ReactNode; detail?: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid w-full gap-1.5 text-sm sm:w-auto sm:min-w-64', className)}>
      {items.map((i, k) => (
        <div key={k} className="flex items-baseline justify-between gap-6">
          <dt className="min-w-0 text-muted-foreground">{i.label}{i.detail && <span className="block text-xs">{i.detail}</span>}</dt>
          <dd className="cifra-m shrink-0 font-semibold">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}
