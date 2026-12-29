import type { ViewMode } from './mode'
import { ChartLine, Ellipsis, House, ReceiptText, type LucideIcon } from 'lucide-react'

export type Route = 'inicio' | 'orcamento' | 'gastos-resumo' | 'lancamentos' | 'assinaturas' | 'categorias' | 'investimentos-resumo' | 'carteira' | 'aportar' | 'notas' | 'proventos' | 'imposto' | 'bens' | 'pessoas' | 'configuracoes'
// módulo que a pessoa pode desligar em Configurações; Configurações fica sempre
export type Module = 'gastos' | 'orcamento' | 'investimentos' | 'bens'

// as quatro áreas do menu; as telas de cada uma são as abas no alto da página. O módulo é por item: "Mais" mistura Bens e Configurações.
export const ROUTES: {
  page: 'Início' | 'Gastos' | 'Investir' | 'Mais'
  icon: LucideIcon
  items: { route: Route; label: string; module: Module | null; gestor?: true /* só aparece para quem tem conta de gestor */ }[]
}[] = [
  { page: 'Início', icon: House, items: [{ route: 'inicio', label: 'Início', module: null }, { route: 'orcamento', label: 'Início', module: 'orcamento' }] },
  {
    page: 'Gastos',
    icon: ReceiptText,
    items: [
      { route: 'gastos-resumo', label: 'Resumo', module: 'gastos' },
      { route: 'lancamentos', label: 'Lançamentos', module: 'gastos' },
      { route: 'assinaturas', label: 'Assinaturas', module: 'gastos' },
      { route: 'categorias', label: 'Categorias', module: 'gastos' },
    ],
  },
  {
    page: 'Investir',
    icon: ChartLine,
    items: [
      { route: 'investimentos-resumo', label: 'Resumo', module: 'investimentos' },
      { route: 'carteira', label: 'Carteira', module: 'investimentos' },
      { route: 'aportar', label: 'Aportar', module: 'investimentos' },
      { route: 'notas', label: 'Notas', module: 'investimentos' },
      { route: 'proventos', label: 'Proventos', module: 'investimentos' },
    ],
  },
  {
    page: 'Mais',
    icon: Ellipsis,
    items: [
      { route: 'imposto', label: 'Imposto de Renda', module: 'investimentos' },
      { route: 'bens', label: 'Bens', module: 'bens' },
      { route: 'pessoas', label: 'Pessoas', module: null, gestor: true },
      { route: 'configuracoes', label: 'Configurações', module: null },
    ],
  },
]

export const MODULES: { key: Module; label: string; hint: string }[] = [
  { key: 'orcamento', label: 'Início', hint: 'orçamento do mês: ganhos, custos, metas e reserva' },
  { key: 'gastos', label: 'Gastos', hint: 'resumo, lançamentos, assinaturas e categorias' },
  { key: 'investimentos', label: 'Investimentos', hint: 'carteira, aporte, notas, proventos, imposto e declaração' },
  { key: 'bens', label: 'Bens', hint: 'imóveis, veículos, financiamentos e patrimônio' },
]

const ITEMS = ROUTES.flatMap(g => g.items)
export const moduleOf = (r: Route): Module | null => ITEMS.find(i => i.route === r)?.module ?? null

/**
 * As áreas e telas de quem está usando: sem os módulos desligados, e Pessoas só para gestor. Área sem tela some.
 * O Início é o Orçamento nos dois modos (resumido no simples); a tela 'inicio' (resumo do mês) não está no menu.
 */
export const visibleRoutes = (isGestor: boolean, enabled: (m: Module | null) => boolean): typeof ROUTES =>
  ROUTES.map(g => ({ ...g, items: g.items.filter(i => i.route !== 'inicio' && (!i.gestor || isGestor) && enabled(i.module)) })).filter(g => g.items.length)

export const gestorOnly = (r: Route): boolean => ITEMS.some(i => i.gestor && i.route === r)

/** Para onde mandar quem está numa tela que o menu não tem (módulo desligado, modo, gestor). null: fica. Modo ou gestor ainda desconhecidos não tiram ninguém da tela. */
export function routeAfterLoad(route: Route, mode: ViewMode | null, isGestor: boolean | null, enabled: (m: Module | null) => boolean): Route | null {
  const menu = visibleRoutes(isGestor === true, enabled).flatMap(g => g.items)
  const pending = gestorOnly(route) && isGestor === null // ainda lendo se é gestor: não manda embora
  const known = mode !== null || route !== 'inicio' // modo ainda desconhecido: o Início simples também fica
  if (pending ? enabled(moduleOf(route)) : !known || menu.some(i => i.route === route)) return null
  return menu[0]?.route ?? 'configuracoes'
}
