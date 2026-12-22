import { BriefcaseBusiness, House, CalendarRange, Car, ChartLine, Coins, FileCheck2, FileText, Landmark, LayoutDashboard, ReceiptText, Repeat, Settings, Tags, Users, type LucideIcon } from 'lucide-react'

export type Route = 'inicio' | 'investimentos-resumo' | 'gastos-resumo' | 'lancamentos' | 'assinaturas' | 'categorias' | 'orcamento' | 'carteira' | 'notas' | 'proventos' | 'imposto' | 'declaracao' | 'bens' | 'pessoas' | 'configuracoes'
// módulo que a pessoa pode desligar em Configurações; Sistema fica sempre
export type Module = 'gastos' | 'orcamento' | 'investimentos' | 'bens'

export const ROUTES: {
  page: 'Início' | 'Últimos gastos' | 'Orçamento mensal' | 'Investimentos' | 'Bens' | 'Acompanhamento' | 'Sistema'
  module: Module | null
  gestor?: true // só aparece para quem tem conta de gestor
  items: { route: Route | null; label: string; disabled: boolean; icon: LucideIcon }[]
}[] = [
  { page: 'Início', module: null, items: [{ route: 'inicio', label: 'Início', disabled: false, icon: House }] },
  { page: 'Orçamento mensal', module: 'orcamento', items: [{ route: 'orcamento', label: 'Mês atual', disabled: false, icon: CalendarRange }] },
  {
    page: 'Últimos gastos', module: 'gastos',
    items: [
      { route: 'gastos-resumo', label: 'Resumo', disabled: false, icon: LayoutDashboard },
      { route: 'lancamentos', label: 'Lançamentos', disabled: false, icon: ReceiptText },
      { route: 'assinaturas', label: 'Assinaturas', disabled: false, icon: Repeat },
      { route: 'categorias', label: 'Categorias', disabled: false, icon: Tags },
    ],
  },
  {
    page: 'Investimentos', module: 'investimentos',
    items: [
      { route: 'investimentos-resumo', label: 'Resumo', disabled: false, icon: ChartLine },
      { route: 'carteira', label: 'Carteira', disabled: false, icon: BriefcaseBusiness },
      { route: 'notas', label: 'Notas', disabled: false, icon: FileText },
      { route: 'proventos', label: 'Proventos', disabled: false, icon: Coins },
      { route: 'imposto', label: 'Imposto', disabled: false, icon: Landmark },
      { route: 'declaracao', label: 'Declaração IR', disabled: false, icon: FileCheck2 },
    ],
  },
  { page: 'Bens', module: 'bens', items: [{ route: 'bens', label: 'Meus bens', disabled: false, icon: Car }] },
  { page: 'Acompanhamento', module: null, gestor: true, items: [{ route: 'pessoas', label: 'Pessoas', disabled: false, icon: Users }] },
  { page: 'Sistema', module: null, items: [{ route: 'configuracoes', label: 'Configurações', disabled: false, icon: Settings }] },
]

export const SIMPLE_ROUTES: Route[] = ['inicio', 'lancamentos', 'orcamento', 'assinaturas', 'configuracoes']

/** Menu do modo: o simples guarda só as telas de SIMPLE_ROUTES; Pessoas aparece para gestor nos dois (e só para ele). */
export const visibleRoutes = (mode: 'simples' | 'avancado', isGestor: boolean): typeof ROUTES =>
  ROUTES.flatMap(g => {
    const items = g.items.filter(i => (i.route === 'pessoas' ? isGestor : mode === 'avancado' || (i.route !== null && SIMPLE_ROUTES.includes(i.route))))
    return items.length ? [{ ...g, items }] : []
  })

export const MODULES: { key: Module; label: string; hint: string }[] = [
  { key: 'orcamento', label: 'Orçamento mensal', hint: 'ganhos, custos, metas e reserva' },
  { key: 'gastos', label: 'Últimos gastos', hint: 'resumo, lançamentos, assinaturas e categorias' },
  { key: 'investimentos', label: 'Investimentos', hint: 'carteira, notas, proventos, imposto e declaração' },
  { key: 'bens', label: 'Bens', hint: 'imóveis, veículos, financiamentos e patrimônio' },
]

export const moduleOf = (r: Route): Module | null => ROUTES.find(g => g.items.some(i => i.route === r))?.module ?? null

export const gestorOnly = (r: Route): boolean => ROUTES.some(g => g.gestor && g.items.some(i => i.route === r))

/** Para onde mandar quem está numa tela que o menu não tem (módulo desligado, modo, gestor). null: fica. Modo ou gestor ainda desconhecidos não tiram ninguém da tela. */
export function routeAfterLoad(route: Route, mode: 'simples' | 'avancado' | null, isGestor: boolean | null, enabled: (m: Module | null) => boolean): Route | null {
  const menu = visibleRoutes(mode ?? 'avancado', isGestor === true).filter(g => enabled(g.module)).flatMap(g => g.items)
  const pending = gestorOnly(route) && isGestor === null // ainda lendo se é gestor: não manda embora
  if (pending ? enabled(moduleOf(route)) : menu.some(i => i.route === route)) return null
  return menu[0]?.route ?? 'configuracoes'
}
