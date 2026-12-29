import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useActingOwner } from '../cloud/actingOwner'
import { EyeToggle } from './HideValues'
import { ModeToggle } from './mode'
import { useModules } from './prefs'
import { visibleRoutes, type Route } from './routes'
import { SyncStatus } from './SyncStatus'
import { ThemeToggle } from './theme'

type Nav = { route: Route; onNavigate: (r: Route) => void }

/** As áreas de quem está usando e a que está aberta. */
function useAreas(route: Route) {
  const { enabled } = useModules()
  const { isGestor } = useActingOwner()
  const areas = visibleRoutes(isGestor === true, enabled)
  return { areas, open: areas.find(a => a.items.some(i => i.route === route)) }
}

/** "yield." com o ponto na cor da marca; no trilho vira "y.". */
export function Logo({ mini = false, className }: { mini?: boolean; className?: string }) {
  return <div className={cn('text-lg font-bold tracking-tight text-foreground select-none', className)}>{mini ? 'y' : 'yield'}<b className="text-primary">.</b></div>
}

/** Sincronização, modo claro ou escuro, modo simples e olhinho: no pé do trilho ou no cabeçalho do celular. */
export const Atalhos = () => <><SyncStatus /><ThemeToggle /><ModeToggle /><EyeToggle /></>

/** Trilho à esquerda, com as quatro áreas (a partir de md; no celular é a TabBar). */
export function Sidebar({ route, onNavigate }: Nav) {
  const { areas, open } = useAreas(route)
  return (
    <aside data-menu className="hidden w-22 shrink-0 flex-col items-center gap-2.5 overflow-y-auto border-r border-sidebar-border bg-sidebar px-2.5 pt-6 pb-4 md:flex">
      <Logo mini className="pb-3" />
      <nav aria-label="Navegação principal" className="flex flex-col gap-0.5">
        {areas.map(a => (
          <Button key={a.page} variant="ghost" data-tour={a.page} aria-current={a === open ? 'page' : undefined} onClick={() => onNavigate(a.items[0].route)}
            className="h-14.5 w-17 flex-col gap-1 px-0 text-2xs text-sidebar-foreground has-[>svg]:px-0 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent/50 dark:aria-[current=page]:bg-sidebar-accent [&_svg]:size-4.5">
            <a.icon aria-hidden />{a.page}
          </Button>
        ))}
      </nav>
      <div className="mt-auto flex flex-col items-center gap-1 pt-4"><Atalhos /></div>
    </aside>
  )
}

/** Barra de vidro solta embaixo, com as mesmas áreas (só no celular). */
export function TabBar({ route, onNavigate }: Nav) {
  const { areas, open } = useAreas(route)
  return (
    <nav aria-label="Navegação principal" className="vidro fixed inset-x-4 bottom-[calc(--spacing(4.5)+env(safe-area-inset-bottom)/2)] z-20 flex gap-0.5 rounded-full p-1.25 md:hidden">
      {areas.map(a => (
        <Button key={a.page} variant="ghost" data-tour={a.page} aria-current={a === open ? 'page' : undefined} onClick={() => onNavigate(a.items[0].route)}
          className="h-14 min-w-0 flex-1 flex-col gap-0.5 rounded-full px-0 text-2xs text-vidro-foreground has-[>svg]:px-0 hover:bg-transparent hover:text-vidro-foreground aria-[current=page]:bg-vidro-ativo aria-[current=page]:text-vidro-ativo-foreground dark:hover:bg-transparent dark:aria-[current=page]:bg-vidro-ativo [&_svg]:size-4.5">
          <a.icon aria-hidden />{a.page}
        </Button>
      ))}
    </nav>
  )
}

/** Abas da área aberta, no alto da página. Área com uma tela só não tem. */
export function Abas({ route, onNavigate }: Nav) {
  const { open } = useAreas(route)
  const aberta = useRef<HTMLButtonElement>(null)
  // a aba aberta fica à vista quando a fileira rola; só ao trocar de tela, senão qualquer redesenho puxaria a página para o topo
  useEffect(() => { aberta.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [route])
  if (!open || open.items.length < 2) return null
  return (
    <nav aria-label={`Telas de ${open.page}`} className="flex gap-5.5 overflow-x-auto border-b">
      {open.items.map(i => (
        <Button key={i.route} variant="ghost" aria-current={i.route === route ? 'page' : undefined} onClick={() => onNavigate(i.route)}
          ref={i.route === route ? aberta : undefined}
          className="h-auto rounded-none border-b-2 border-transparent px-0 pt-1 pb-2.5 text-sm text-muted-foreground hover:bg-transparent hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground dark:hover:bg-transparent">
          {i.label}
        </Button>
      ))}
    </nav>
  )
}
