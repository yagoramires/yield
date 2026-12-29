import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Nome à esquerda e valor à direita, uma linha embaixo da outra, com um fio entre elas. Item vazio some. */
export function Linhas({ items, className }: { items: (readonly [label: ReactNode, value: ReactNode] | false | null | undefined)[]; className?: string }) {
  return (
    <dl className={cn('divide-y text-sm', className)}>
      {items.map((i, k) => i && (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="min-w-0 text-muted-foreground">{i[0]}</dt>
          <dd className="max-w-2/3 shrink-0 text-right">{i[1]}</dd>
        </div>
      ))}
    </dl>
  )
}
