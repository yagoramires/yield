import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Glyph } from '@/ui/CategoryIcon'
import { ASSUNTO, ico, ICO_BAR } from '@/ui/palette'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

/** Card de KPI do topo das telas: coluna flex, sub numa linha só com reticências e barra no fim (mt-auto), então nunca desalinha. */
export function KpiCard({ label, value, sub, progress, icon, about, className }: {
  /** rótulo em cima, ex.: "Entrou" */
  label: ReactNode
  /** valor em destaque (use <Money/> para dinheiro) */
  value: ReactNode
  /** linha de apoio embaixo do valor; corta com reticências */
  sub?: ReactNode
  /** barra opcional, 0 a 100 (passa de 100 fica cheia) */
  progress?: number
  /** ícone do assunto, no círculo ao lado do rótulo */
  icon: ReactNode
  /** assunto do número: dá a cor do ícone e do fundo */
  about: keyof typeof ASSUNTO
  /** classes extras do card */
  className?: string
}) {
  return (
    <Card style={ico(ASSUNTO[about])} className={cn('h-full min-w-0 gap-0 border-[color-mix(in_srgb,var(--ico)_18%,var(--border))] bg-[color-mix(in_srgb,var(--ico)_6%,var(--card))] p-4 light:bg-[color-mix(in_srgb,var(--ico)_14%,var(--card))]', className)}>
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground [&_svg]:size-3.5"><Glyph color={ASSUNTO[about]} size={28}>{icon}</Glyph><span className="truncate">{label}</span></div>
      <div className="mt-2 mb-0.5 truncate font-mono text-lg leading-tight sm:text-kpi font-semibold tracking-tight text-foreground tabular-nums">{value}</div>
      {sub && <div className={cn('truncate text-xs text-muted-foreground', progress != null && 'mb-2.5')}>{sub}</div>}
      {progress != null && <Progress value={Math.max(0, Math.min(100, progress))} className={cn('mt-auto h-1.5', ICO_BAR)} aria-label={typeof label === 'string' ? label : undefined} />}
    </Card>
  )
}
