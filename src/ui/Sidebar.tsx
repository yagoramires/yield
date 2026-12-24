import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { EyeToggle } from './HideValues'
import { ThemeToggle } from './theme'
import { useModules } from './prefs'
import { SyncStatus } from './SyncStatus'
import { ModeToggle, useViewMode } from './mode'
import { visibleRoutes, type Route } from './routes'
import { useActingOwner } from '../cloud/actingOwner'
import { Button } from '@/components/ui/button'
import {
  Sidebar as UISidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from '@/components/ui/sidebar'

/** "yield." com o ponto na cor da marca; recolhido vira "y.". */
export function Logo({ mini = false }: { mini?: boolean }) {
  return <div className="text-base font-bold text-foreground select-none">{mini ? 'y' : 'yield'}<b className="text-primary">.</b></div>
}

/** Menu do app (shadcn Sidebar): no desktop recolhe para só ícones (lembra a escolha); no celular abre como Sheet. */
export function Sidebar({ route, onNavigate }: { route: Route; onNavigate: (r: Route) => void }) {
  const { enabled } = useModules()
  const { isGestor } = useActingOwner()
  const mode = useViewMode()
  const { state, isMobile, toggleSidebar, setOpenMobile } = useSidebar()
  const mini = state === 'collapsed' && !isMobile // o menu aberto no celular é sempre o completo
  const go = (r: Route) => { setOpenMobile(false); onNavigate(r) }
  const groups = visibleRoutes(mode ?? 'simples', isGestor === true).map(g => ({ ...g, items: g.items.filter(i => enabled(i.module)) })).filter(g => g.items.length)
  const collapse = !isMobile && (
    <Button variant="ghost" size="icon-sm" aria-label={mini ? 'Expandir menu' : 'Recolher menu'} title={mini ? 'Expandir menu' : 'Recolher menu'} onClick={toggleSidebar}>
      {mini ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
    </Button>
  )
  return (
    <UISidebar collapsible="icon">
      <SidebarHeader>
        {/* aberto: yield. · tema · modo · olho · recolher; recolhido (em coluna): y. · expandir · tema · modo · olho — a ordem do Tab é a da tela */}
        <div className="flex items-center gap-0.5 px-1.5 pt-1 pb-2 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1.5 group-data-[collapsible=icon]:px-0">
          <div className="mr-auto group-data-[collapsible=icon]:mr-0 group-data-[collapsible=icon]:mb-1"><Logo mini={mini} /></div>
          {mini && collapse}<ThemeToggle /><ModeToggle /><EyeToggle />{!mini && collapse}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav id="app-navigation" aria-label="Navegação principal">
          {groups.map(({ page, items }) => (
            <SidebarGroup key={page ?? 'inicio'} className="py-1">
              {page && <SidebarGroupLabel>{page}</SidebarGroupLabel>}
              <SidebarMenu>
                {items.map(({ route: r, label, icon: Icon }) => (
                  <SidebarMenuItem key={r}>
                    <SidebarMenuButton
                      isActive={r === route}
                      aria-current={r === route ? 'page' : undefined}
                      tooltip={page ? `${page} · ${label}` : label}
                      data-tour={r}
                      className="data-[active=true]:bg-primary/12 data-[active=true]:text-sidebar-accent-foreground data-[active=true]:[&>svg]:text-primary"
                      onClick={() => go(r)}
                    >
                      <Icon aria-hidden /><span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SyncStatus mini={mini} />
      </SidebarFooter>
    </UISidebar>
  )
}
