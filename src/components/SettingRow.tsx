import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/** Tira a moldura dos cards de dentro: a linha já é o card. */
const UNCARD = '[&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:p-0 [&_[data-slot=card]]:shadow-none'

/** Linha de ajuste: ícone, título, resumo e um botão que abre o conteúdo embaixo (ou um controle fixo em `right`). Usada em Configurações e no setup. */
export function SettingRow({ id, icon, title, sub, badge, action, right, open, onToggle, children }: {
  /** id do elemento (para rolar até ele) */
  id?: string
  /** ícone lucide, já com aria-hidden */
  icon: ReactNode
  title: ReactNode
  /** resumo cinza embaixo do título */
  sub?: ReactNode
  /** selo ao lado do botão (ex.: "Conectado", "erro") */
  badge?: ReactNode
  /** texto do botão que abre o conteúdo; sem ele a linha não abre */
  action?: string
  /** controle no lugar do botão (ex.: o seletor de tema); no celular desce para baixo */
  right?: ReactNode
  open?: boolean
  onToggle?(): void
  /** o que aparece com a linha aberta */
  children?: ReactNode
}) {
  return (
    <div id={id} className="scroll-mt-4 border-t py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground [&_svg]:size-4" aria-hidden>{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-foreground">{title}</div>
          {sub && <div className="truncate text-xs text-muted-foreground">{sub}</div>}
        </div>
        {badge}
        {action && <Button size="sm" variant="outline" aria-expanded={open} onClick={onToggle}>{open ? 'Fechar' : action}</Button>}
        {right && <div className="max-sm:w-full max-sm:pl-11">{right}</div>}
      </div>
      {open && children && <div className={cn('mt-3 flex min-w-0 flex-col gap-4 sm:pl-11', UNCARD)}>{children}</div>}
    </div>
  )
}
