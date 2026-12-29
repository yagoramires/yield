import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

/** Barra de quanto já foi do planejado. Passou: a sobra fica vermelha no fim, menos em `boa` (guardar ou receber mais que o plano é bom). */
export function Barra({ real, plan, mark, boa, label, className, style }: {
  real: number
  plan: number
  /** traço em 0–100: onde deveria estar hoje, ou o mês anterior */
  mark?: number
  boa?: boolean
  label?: string
  /** a cor vem de `[--barra:...]`; sem ela, a principal do tema */
  className?: string
  style?: CSSProperties
}) {
  const pct = plan > 0 ? (real / plan) * 100 : real > 0 ? 100 : 0
  const passou = !boa && plan > 0 && pct > 100
  const cheio = passou ? Math.min(98.5, 10_000 / pct) : Math.max(0, Math.min(100, pct))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(Math.min(100, Math.max(0, pct)))} aria-valuemin={0} aria-valuemax={100} className={cn('relative h-2 w-full rounded-full bg-muted', className)} style={style}>
      <div className={cn('absolute inset-y-0 left-0 bg-(--barra,var(--primary))', passou ? 'rounded-l-full' : 'rounded-full')} style={{ width: `${cheio}%` }} />
      {passou && <div className="absolute inset-y-0 right-0 rounded-r-full border-l-2 border-card bg-(--barra-passou,var(--destructive))" style={{ width: `${100 - cheio}%` }} />}
      {mark !== undefined && <div aria-hidden className="absolute -inset-y-1 w-0.5 bg-foreground ring-2 ring-card" style={{ left: `${Math.min(99.5, mark)}%` }} />}
    </div>
  )
}
