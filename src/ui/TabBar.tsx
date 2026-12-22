import { Ellipsis } from 'lucide-react'
import { visibleRoutes, type Route } from './routes'
import { useModules } from './prefs'
import { useViewMode } from './mode'
import { useActingOwner } from '../cloud/actingOwner'

const SHORT: Partial<Record<Route, string>> = { orcamento: 'Orçamento', 'gastos-resumo': 'Gastos' }
const MAX = 6 // até aqui cabem todos; acima disso, 4 + "Mais" (abre o menu completo)

/** Barra de abas fixa embaixo no celular (CSS esconde acima de 768px). */
export function TabBar({ route, onNavigate, menuOpen, onMore }: { route: Route; onNavigate: (r: Route) => void; menuOpen: boolean; onMore: () => void }) {
  const { enabled } = useModules()
  const { isGestor } = useActingOwner()
  const mode = useViewMode()
  const all = visibleRoutes(mode ?? 'avancado', isGestor === true).filter(g => enabled(g.module)).flatMap(g => g.items).filter(i => i.route && !i.disabled)
  const more = all.length > MAX
  const items = more ? all.slice(0, 4) : all
  const inMore = more && !items.some(i => i.route === route) // tela aberta mora no "Mais"
  return (
    <nav className="tabbar" aria-label="Abas">
      {items.map(({ route: r, label, icon: Icon }) => (
        <button key={r} className={r === route ? 'tab on' : 'tab'} aria-current={r === route ? 'page' : undefined} onClick={() => r && onNavigate(r)}>
          <Icon size={18} aria-hidden /><span>{(r && SHORT[r]) ?? label}</span>
        </button>
      ))}
      {more && (
        <button className={menuOpen || inMore ? 'tab on' : 'tab'} aria-current={inMore ? 'page' : undefined} aria-controls="app-navigation" aria-expanded={menuOpen} onClick={onMore}>
          <Ellipsis size={18} aria-hidden /><span>Mais</span>
        </button>
      )}
    </nav>
  )
}
