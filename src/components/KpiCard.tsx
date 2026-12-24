import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

/** Card de KPI do topo das telas: coluna flex, sub numa linha só com reticências e barra no fim (mt-auto), então nunca desalinha. */
export function KpiCard({ label, value, sub, progress, icon, className }: {
  /** rótulo em cima, ex.: "Entrou" */
  label: ReactNode
  /** valor em destaque (use <Money/> para dinheiro) */
  value: ReactNode
  /** linha de apoio embaixo do valor; corta com reticências */
  sub?: ReactNode
  /** barra opcional, 0 a 100 (passa de 100 fica cheia) */
  progress?: number
  /** ícone pequeno ao lado do rótulo */
  icon?: ReactNode
  /** classes extras do card */
  className?: string
}) {
  return (
    <Card className={cn('h-full min-w-0 gap-0 p-4', className)}>
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">{icon}<span className="truncate">{label}</span></div>
      <div className="mt-1 mb-0.5 truncate font-mono text-lg leading-tight sm:text-kpi font-semibold tracking-tight text-foreground tabular-nums">{value}</div>
      {sub && <div className={cn('truncate text-xs text-muted-foreground', progress != null && 'mb-2.5')}>{sub}</div>}
      {progress != null && <Progress value={Math.max(0, Math.min(100, progress))} className="mt-auto h-1.5 bg-muted" aria-label={typeof label === 'string' ? label : undefined} />}
    </Card>
  )
}
