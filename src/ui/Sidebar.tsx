import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { EyeToggle } from './HideValues'
import { ThemeToggle } from './theme'
import { ModeToggle, useViewMode } from './mode'
import { useModules, useSidebarMini } from './prefs'
import { SyncStatus } from './SyncStatus'
import { visibleRoutes, type Route } from './routes'
import { useEffect, useRef } from 'react'
import { useActingOwner } from '../cloud/actingOwner'

export function Sidebar({ route, onNavigate, open = false }: { route: Route; onNavigate: (r: Route) => void; open?: boolean }) {
  const { enabled } = useModules()
  const { isGestor } = useActingOwner()
  const mode = useViewMode()
  const { mini: saved, toggle } = useSidebarMini()
  const mini = saved && !open // o menu aberto no celular é sempre o completo
  // o botão muda de lugar ao recolher (é recriado): devolve o foco a ele para quem usa o teclado
  const nav = useRef<HTMLElement>(null)
  const refocus = useRef(false)
  useEffect(() => { if (refocus.current) { nav.current?.querySelector<HTMLButtonElement>('.menu-collapse')?.focus(); refocus.current = false } }, [mini])
  const collapse = <button className="icon-btn sq menu-collapse" aria-label={mini ? 'Expandir menu' : 'Recolher menu'} title={mini ? 'Expandir menu' : 'Recolher menu'} onClick={() => { refocus.current = true; toggle() }}>
        {mini ? <PanelLeftOpen size={14} aria-hidden /> : <PanelLeftClose size={14} aria-hidden />}
      </button>
  return (
    <nav ref={nav} id="app-navigation" aria-label="Navegação principal" className={`sidebar${open ? ' is-open' : ''}${mini ? ' mini' : ''}`}>
      {/* aberto: yield. · tema · olho · recolher; recolhido (em coluna): y. · expandir · tema · olho — a ordem do Tab é a da tela */}
      <div className="logo-row"><div className="logo">{mini ? 'y' : 'yield'}<b>.</b></div>{mini && collapse}<ThemeToggle /><ModeToggle /><EyeToggle />{!mini && collapse}</div>
      {visibleRoutes(mode ?? 'avancado', isGestor === true).filter(g => enabled(g.module)).map(({ page, module, items }) => (
        <div key={page} style={{ display: 'contents' }}>
          <div className={items.some(i => i.route === route) ? 'group on' : 'group'} data-tour={module ? 'abas' : items[0]?.route === 'configuracoes' ? 'config' : undefined}>{page}</div>
          {items.map(({ route: r, label, disabled, icon: Icon }) => (
            <button
              key={label}
              className={r === route ? 'item on' : 'item'}
              data-tour={module ? 'abas' : r === 'configuracoes' ? 'config' : undefined}
              aria-current={r === route ? 'page' : undefined}
              aria-label={mini ? `${page}: ${label}` : undefined}
              title={mini ? `${page} · ${label}` : undefined}
              disabled={disabled}
              onClick={() => r && onNavigate(r)}
            >
              <Icon size={15} aria-hidden /><span className="lbl">{label}</span>
              {disabled && <small>em breve</small>}
            </button>
          ))}
        </div>
      ))}
      <SyncStatus mini={mini} />
    </nav>
  )
}
