import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { ico, TINT } from '@/ui/palette'
import { Button } from '@/components/ui/button'

/** Tira a moldura dos cards de dentro: a linha já é o card. */
const UNCARD = '[&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:p-0 [&_[data-slot=card]]:shadow-none'

/** Linha de ajuste: ícone, título e resumo; tocar nela abre o conteúdo embaixo. Usada em Configurações e no setup. */
export function SettingRow({ id, icon, color = TINT.azul, title, sub, badge, open, onToggle, children }: {
  /** id do elemento (para rolar até ele) */
  id?: string
  /** ícone lucide, já com aria-hidden */
  icon: ReactNode
  /** cor do ícone (uma por grupo) */
  color?: string
  title: ReactNode
  /** resumo cinza embaixo do título */
  sub?: ReactNode
  /** selo antes da seta (ex.: "Conectado", "erro") */
  badge?: ReactNode
  open: boolean
  onToggle(): void
  /** o que aparece com a linha aberta */
  children?: ReactNode
}) {
  const Seta = open ? ChevronDown : ChevronRight
  return (
    <div id={id} className="scroll-mt-4">
      <Button variant="ghost" aria-expanded={open} onClick={onToggle} className={cn('-mx-3 flex h-auto w-[calc(100%+1.5rem)] justify-start gap-3.5 rounded-2xl px-3 py-2.5 text-left', open && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
        <span className="grid size-9 shrink-0 place-items-center rounded-ico bg-ico-soft text-ico-forma [&_svg]:size-4.5" style={ico(color)} aria-hidden>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          {sub && <span className="block truncate text-xs font-normal text-muted-foreground">{sub}</span>}
        </span>
        {badge}
        <Seta className="text-muted-foreground" aria-hidden />
      </Button>
      {open && children && <div className={cn('flex min-w-0 flex-col gap-5 py-4 sm:pl-12.5', UNCARD)}>{children}</div>}
    </div>
  )
}

/** Um ajuste dentro da linha aberta: nome, explicação e o botão à direita. */
export function SettingItem({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="min-w-0 grow basis-40"><h3 className="text-sm font-semibold">{title}</h3>{sub && <div className="text-xs text-muted-foreground">{sub}</div>}</div>
      {children && <div className="flex items-center gap-2.5">{children}</div>}
    </div>
  )
}
