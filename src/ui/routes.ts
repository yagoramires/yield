import { BriefcaseBusiness, Car, ChartLine, Coins, FileText, House, Landmark, LayoutDashboard, ReceiptText, Repeat, Settings, Tags, type LucideIcon } from 'lucide-react'

export type Route = 'orcamento' | 'gastos-resumo' | 'lancamentos' | 'assinaturas' | 'categorias' | 'investimentos-resumo' | 'carteira' | 'notas' | 'proventos' | 'imposto' | 'bens' | 'configuracoes'
// módulo que a pessoa pode desligar em Configurações; Configurações fica sempre
export type Module = 'gastos' | 'orcamento' | 'investimentos' | 'bens'

// grupos do menu; page null = item solto no topo (Início). O módulo é por item: o grupo "Mais" mistura Bens e Configurações.
export const ROUTES: {
  page: 'Gastos' | 'Investimentos' | 'Mais' | null
  items: { route: Route; label: string; module: Module | null; icon: LucideIcon }[]
}[] = [
  { page: null, items: [{ route: 'orcamento', label: 'Início', module: 'orcamento', icon: House }] },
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
