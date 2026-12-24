import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']

export type StackedSegment = {
  /** nome na legenda */
  label: string
  /** tamanho do pedaço (qualquer unidade, ex.: centavos); ≤ 0 não aparece */
  value: number
  /** cor CSS; sem ela usa as --chart-1..5 em ordem */
  color?: string
}

/** Barra empilhada em HTML com legenda (nome, % e valor). Ex.: "Pra onde foi o dinheiro". */
export function StackedBar({ segments, format, legend = true, className }: {
  /** pedaços da barra, na ordem */
  segments: StackedSegment[]
  /** formata o valor na legenda (ex.: c => <Money cents={c}/>); sem ele mostra só a % */
  format?: (value: number) => ReactNode
  /** mostra a legenda embaixo (padrão: sim) */
  legend?: boolean
  /** classes extras do contêiner */
  className?: string
}) {
  const shown = segments.filter(s => s.value > 0).map((s, i) => ({ ...s, color: s.color ?? COLORS[i % COLORS.length] }))
  const total = shown.reduce((t, s) => t + s.value, 0)
  const pct = (v: number) => (total ? (v / total) * 100 : 0)
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={shown.map(s => `${s.label} ${Math.round(pct(s.value))}%`).join(', ')}>
        {shown.map(s => <div key={s.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${pct(s.value)}%`, background: s.color }} />)}
      </div>
      {legend && (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
          {shown.map(s => (
            <li key={s.label} className="flex min-w-0 items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
              <span className="truncate text-foreground">{s.label}</span>
              <span className="ml-auto text-muted-foreground tabular-nums">{Math.round(pct(s.value))}%</span>
              {format && <span className="text-foreground tabular-nums">{format(s.value)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
