import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Cabeçalho de tela: título e subtítulo à esquerda, ações à direita (quebra para baixo no celular). */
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
    <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h1 className="m-0 text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
