import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']

export type StackedSegment = {
  /** nome na legenda */
  label: string
  /** tamanho do pedaço (qualquer unidade, ex.: centavos); ≤ 0 não aparece */
  value: number
  /** cor CSS; sem ela usa as --chart-1..5 em ordem */
  color?: string
  /** apoio embaixo do valor na legenda */
  sub?: ReactNode
  /** abre o detalhe: a legenda vira botão */
  onClick?(): void
}

/** Barra única repartida, com a legenda em colunas (nome, % e valor). Ex.: "Onde está". */
export function StackedBar({ segments, format, legend = true, className }: {
  /** pedaços da barra, na ordem */
  segments: StackedSegment[]
  /** formata o valor na legenda (ex.: c => <Money cents={c} plain />); sem ele mostra só a % */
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
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-sm" role="img" aria-label={shown.map(s => `${s.label} ${Math.round(pct(s.value))}%`).join(', ')}>
        {shown.map((s, i) => <div key={i} className="h-full min-w-0.5" style={{ width: `${pct(s.value)}%`, background: s.color }} />)}
      </div>
      {legend && (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((s, i) => {
            const corpo = (
              <>
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="size-2.5 shrink-0 rounded-xs" style={{ background: s.color }} aria-hidden />
                  <span className="truncate">{s.label}</span>
                  <span className="text-muted-foreground tabular-nums">{Math.round(pct(s.value))}%</span>
                </span>
                {format && <span className="block truncate text-lg leading-tight font-semibold tabular-nums sm:text-kpi">{format(s.value)}</span>}
                {s.sub && <span className="mt-0.5 block text-xs whitespace-normal text-muted-foreground">{s.sub}</span>}
              </>
            )
            return (
              <li key={i} className="min-w-0">
                {s.onClick ? <Button variant="ghost" onClick={s.onClick} title={`Ver ${s.label}`} className="-m-2 block h-auto w-[calc(100%+1rem)] rounded-xl p-2 text-left font-normal">{corpo}</Button> : corpo}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
