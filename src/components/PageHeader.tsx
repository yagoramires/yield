import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Cabeçalho de tela: título à esquerda, ações à direita e a linha de apoio embaixo. O que não cabe quebra para baixo. */
export function PageHeader({ title, subtitle, actions, className }: {
  /** título da tela (h1) */
  title: ReactNode
  /** linha cinza embaixo do título */
  subtitle?: ReactNode
  /** botões, MonthNav etc., alinhados à direita */
  actions?: ReactNode
  /** classes extras do contêiner */
  className?: string
}) {
  return (
    <header className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-2 sm:gap-x-3', className)}>
      <h1 className="mr-auto min-w-0 text-kpi leading-tight font-semibold tracking-tight text-foreground sm:text-titulo">{title}</h1>
      {actions}
      {subtitle && <p className="-mt-1 basis-full text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  )
}
