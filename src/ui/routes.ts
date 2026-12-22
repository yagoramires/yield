import { BriefcaseBusiness, CalendarRange, Car, ChartLine, Coins, FileCheck2, FileText, Landmark, LayoutDashboard, ReceiptText, Repeat, Settings, Tags, Users, type LucideIcon } from 'lucide-react'

export type Route = 'investimentos-resumo' | 'gastos-resumo' | 'lancamentos' | 'assinaturas' | 'categorias' | 'orcamento' | 'carteira' | 'notas' | 'proventos' | 'imposto' | 'declaracao' | 'bens' | 'pessoas' | 'configuracoes'
// módulo que a pessoa pode desligar em Configurações; Sistema fica sempre
export type Module = 'gastos' | 'orcamento' | 'investimentos' | 'bens'

export const ROUTES: {
  page: 'Últimos gastos' | 'Orçamento mensal' | 'Investimentos' | 'Bens' | 'Acompanhamento' | 'Sistema'
  module: Module | null
  gestor?: true // só aparece para quem tem conta de gestor
  items: { route: Route | null; label: string; disabled: boolean; icon: LucideIcon }[]
}[] = [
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

export const MODULES: { key: Module; label: string; hint: string }[] = [
  { key: 'orcamento', label: 'Orçamento mensal', hint: 'ganhos, custos, metas e reserva' },
  { key: 'gastos', label: 'Últimos gastos', hint: 'resumo, lançamentos, assinaturas e categorias' },
  { key: 'investimentos', label: 'Investimentos', hint: 'carteira, notas, proventos, imposto e declaração' },
  { key: 'bens', label: 'Bens', hint: 'imóveis, veículos, financiamentos e patrimônio' },
]

export const moduleOf = (r: Route): Module | null => ROUTES.find(g => g.items.some(i => i.route === r))?.module ?? null

export const gestorOnly = (r: Route): boolean => ROUTES.some(g => g.gestor && g.items.some(i => i.route === r))
