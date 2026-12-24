import type { ViewMode } from './mode'
import { BriefcaseBusiness, Car, ChartLine, Coins, FileText, House, Landmark, LayoutDashboard, ReceiptText, Repeat, Settings, Tags, Users, type LucideIcon } from 'lucide-react'

export type Route = 'inicio' | 'orcamento' | 'gastos-resumo' | 'lancamentos' | 'assinaturas' | 'categorias' | 'investimentos-resumo' | 'carteira' | 'notas' | 'proventos' | 'imposto' | 'bens' | 'pessoas' | 'configuracoes'
// módulo que a pessoa pode desligar em Configurações; Configurações fica sempre
export type Module = 'gastos' | 'orcamento' | 'investimentos' | 'bens'

// grupos do menu; page null = item solto no topo (Início: o do modo simples ou, no avançado, o Orçamento). O módulo é por item: o grupo "Mais" mistura Bens e Configurações.
export const ROUTES: {
  page: 'Gastos' | 'Investimentos' | 'Mais' | null
  items: { route: Route; label: string; module: Module | null; icon: LucideIcon; gestor?: true /* só aparece para quem tem conta de gestor */ }[]
}[] = [
  { page: null, items: [{ route: 'inicio', label: 'Início', module: null, icon: House }, { route: 'orcamento', label: 'Início', module: 'orcamento', icon: House }] },
  {
    page: 'Gastos',
    items: [
      { route: 'gastos-resumo', label: 'Resumo', module: 'gastos', icon: LayoutDashboard },
      { route: 'lancamentos', label: 'Lançamentos', module: 'gastos', icon: ReceiptText },
      { route: 'assinaturas', label: 'Assinaturas', module: 'gastos', icon: Repeat },
      { route: 'categorias', label: 'Categorias', module: 'gastos', icon: Tags },
    ],
  },
  {
    page: 'Investimentos',
    items: [
      { route: 'investimentos-resumo', label: 'Resumo', module: 'investimentos', icon: ChartLine },
      { route: 'carteira', label: 'Carteira', module: 'investimentos', icon: BriefcaseBusiness },
      { route: 'notas', label: 'Notas', module: 'investimentos', icon: FileText },
      { route: 'proventos', label: 'Proventos', module: 'investimentos', icon: Coins },
    ],
  },
  {
    page: 'Mais',
    items: [
      { route: 'imposto', label: 'Imposto de Renda', module: 'investimentos', icon: Landmark },
      { route: 'bens', label: 'Bens', module: 'bens', icon: Car },
      { route: 'pessoas', label: 'Pessoas', module: null, icon: Users, gestor: true },
      { route: 'configuracoes', label: 'Configurações', module: null, icon: Settings },
    ],
  },
]

export const MODULES: { key: Module; label: string; hint: string }[] = [
  { key: 'orcamento', label: 'Início', hint: 'orçamento do mês: ganhos, custos, metas e reserva' },
  { key: 'gastos', label: 'Gastos', hint: 'resumo, lançamentos, assinaturas e categorias' },
  { key: 'investimentos', label: 'Investimentos', hint: 'carteira, notas, proventos, imposto e declaração' },
  { key: 'bens', label: 'Bens', hint: 'imóveis, veículos, financiamentos e patrimônio' },
]

const ITEMS = ROUTES.flatMap(g => g.items)
export const moduleOf = (r: Route): Module | null => ITEMS.find(i => i.route === r)?.module ?? null
/** Rótulos das telas de um módulo (o setup mostra quais abas ele liga). */
export const labelsOf = (m: Module): string[] => ITEMS.filter(i => i.module === m).map(i => i.label)

export const SIMPLE_ROUTES: Route[] = ['inicio', 'lancamentos', 'orcamento', 'assinaturas', 'configuracoes']

/**
 * Menu do modo: o simples guarda só as telas de SIMPLE_ROUTES (o Orçamento vira "Orçamento", o Início é o resumo do mês);
 * o avançado não tem o Início simples (o Orçamento é o Início). Pessoas aparece para gestor nos dois (e só para ele).
 */
export const visibleRoutes = (mode: ViewMode, isGestor: boolean): typeof ROUTES =>
  ROUTES.flatMap(g => {
    const items = g.items
      .filter(i => (i.gestor ? isGestor : mode === 'avancado' ? i.route !== 'inicio' : SIMPLE_ROUTES.includes(i.route)))
      .map(i => (mode === 'simples' && i.route === 'orcamento' ? { ...i, label: 'Orçamento' } : i))
    return items.length ? [{ ...g, items }] : []
  })

export const gestorOnly = (r: Route): boolean => ITEMS.some(i => i.gestor && i.route === r)

/** Para onde mandar quem está numa tela que o menu não tem (módulo desligado, modo, gestor). null: fica. Modo ou gestor ainda desconhecidos não tiram ninguém da tela. */
export function routeAfterLoad(route: Route, mode: ViewMode | null, isGestor: boolean | null, enabled: (m: Module | null) => boolean): Route | null {
  const menu = visibleRoutes(mode ?? 'avancado', isGestor === true).flatMap(g => g.items).filter(i => enabled(i.module))
  const pending = gestorOnly(route) && isGestor === null // ainda lendo se é gestor: não manda embora
  const known = mode !== null || route !== 'inicio' // modo ainda desconhecido: o Início simples também fica
  if (pending ? enabled(moduleOf(route)) : !known || menu.some(i => i.route === route)) return null
  return menu[0]?.route ?? 'configuracoes'
}
