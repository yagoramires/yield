import { Ellipsis } from 'lucide-react'
import { visibleRoutes, type Route } from './routes'
import { useModules } from './prefs'
import { useActingOwner } from '../cloud/actingOwner'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

const SHORT: Partial<Record<Route, string>> = { orcamento: 'Orçamento', 'gastos-resumo': 'Gastos', 'investimentos-resumo': 'Investimentos' }
// fixas embaixo: o orçamento (Início) e os resumos de gastos e de investimentos; o resto fica no "Mais" (abre o menu completo)
const FIXAS: Route[] = ['inicio', 'orcamento', 'gastos-resumo', 'investimentos-resumo']
const TAB = 'h-14 min-w-0 flex-1 flex-col gap-1 rounded-none px-0.5 has-[>svg]:px-0.5 text-xs font-normal text-muted-foreground hover:bg-transparent aria-[current=page]:text-primary [&_svg]:size-4.5'

/** Barra de abas fixa embaixo no celular (some a partir de md, onde o menu lateral fica sempre à vista). */
export function TabBar({ route, onNavigate }: { route: Route; onNavigate: (r: Route) => void }) {
  const { enabled } = useModules()
  const { isGestor } = useActingOwner()
  const { openMobile, setOpenMobile } = useSidebar()
  const all = visibleRoutes(isGestor === true).flatMap(g => g.items).filter(i => enabled(i.module))
  // o Orçamento se chama Início no menu e assim fica
  const label = (r: Route, l: string) => (l === 'Início' ? l : SHORT[r] ?? l)
  const items = all.filter(i => FIXAS.includes(i.route))
  const more = items.length < all.length
  const inMore = more && !items.some(i => i.route === route) // tela aberta mora no "Mais"
  return (
    <nav aria-label="Abas" className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map(({ route: r, label: l, icon: Icon }) => (
        <Button key={r} variant="ghost" className={TAB} aria-current={r === route ? 'page' : undefined} onClick={() => onNavigate(r)}>
          <Icon aria-hidden /><span className="max-w-full truncate">{label(r, l)}</span>
        </Button>
      ))}
      {more && (
        <Button variant="ghost" className={cn(TAB, openMobile && 'text-primary')} aria-current={inMore ? 'page' : undefined} aria-controls="app-navigation" aria-expanded={openMobile} onClick={() => setOpenMobile(!openMobile)}>
          <Ellipsis aria-hidden /><span>Mais</span>
        </Button>
      )}
    </nav>
  )
}
