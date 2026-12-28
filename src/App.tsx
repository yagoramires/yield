import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Logo, Sidebar } from './ui/Sidebar'
import { TabBar } from './ui/TabBar'
import { Aportar } from './pages/Aportar'
import { Carteira } from './pages/Carteira'
import { Notas } from './pages/Notas'
import { ImpostoIR } from './pages/ImpostoIR'
import { Proventos } from './pages/Proventos'
import { Configuracoes } from './pages/Configuracoes'
import { ResumoGastos } from './pages/ResumoGastos'
import { ResumoInvestimentos } from './pages/ResumoInvestimentos'
import { Lancamentos } from './pages/Lancamentos'
import { Assinaturas } from './pages/Assinaturas'
import { Categorias } from './pages/Categorias'
import { Orcamento } from './pages/Orcamento'
import { Bens } from './pages/Bens'
import { Inicio } from './pages/Inicio'
import { Pessoas } from './pages/Pessoas'
import { openOn, useActingOwner, ViewingAs } from './cloud/actingOwner'
import { ROUTES, routeAfterLoad, type Route } from './ui/routes'
import { useModules, useSidebarMini } from './ui/prefs'
import { EyeToggle, useHideValues } from './ui/HideValues'
import { ThemeToggle } from './ui/theme'
import { ModeToggle, useViewMode } from './ui/mode'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { UpdateBanner } from './ui/Atualizacao'
import { ConviteBanner } from './ui/ConviteBanner'
import { setOnboarding, useOnboarding } from './onboarding/state'
import { Wizard } from './onboarding/Wizard'
import { Tour } from './onboarding/Tour'
import type { SectionId } from './pages/configuracoes/secoes'

const TITLES = Object.fromEntries(
  ROUTES.flatMap(p => p.items).map(i => [i.route, i.label]),
) as Record<Route, string>
const title = (r: Route) => TITLES[r]

export default function App() {
  // abre na última tela usada; storage pode falhar (modo privado, dados limpos) e aí cai no Início
  const [route, setRoute] = useState<Route>(() => {
    try {
      const saved = localStorage.getItem('yield.route')
      return ROUTES.some(g => g.items.some(i => i.route === saved)) ? (saved as Route) : 'inicio'
    } catch { return 'inicio' }
  })
  useEffect(() => { try { localStorage.setItem('yield.route', route) } catch { /* sem storage, só não lembra */ } }, [route])
  const { actAs, isGestor } = useActingOwner()
  const mode = useViewMode()
  // tela que o menu não tem (módulo desligado, modo simples, Pessoas sem ser gestor): vai para a primeira do menu; sem saber modo/gestor, fica
  const { enabled } = useModules()
  useEffect(() => {
    const to = routeAfterLoad(route, mode, isGestor, enabled)
    if (to) setRoute(to)
  }, [route, mode, enabled, isGestor])
  const [provMonth, setProvMonth] = useState('') // mês clicado no Resumo, para Proventos abrir filtrado
  const [carteiraClass, setCarteiraClass] = useState<string | null>(null) // classe clicada no Resumo, para a Carteira abrir nela
  const [carteiraItem, setCarteiraItem] = useState<string | null>(null) // ativo clicado no Aportar
  const [settingsAt, setSettingsAt] = useState<SectionId>() // seção pedida por um link "Configurações" de outra tela
  const { mini, toggle: toggleMini } = useSidebarMini()
  useHideValues() // o olhinho vale para o app todo: ligar ou desligar redesenha as telas com os valores ocultos ou não
  const openSettings = (at?: SectionId) => { setSettingsAt(at); setRoute('configuracoes') }
  const navigate = (next: Route) => { setSettingsAt(undefined); setProvMonth(''); setCarteiraClass(null); setCarteiraItem(null); setRoute(next) }
  const ob = useOnboarding()
  const endTour = useCallback(() => setOnboarding({ tour: false }), [])
  // setup inicial no lugar do app
  if (ob.setup !== null) return <Wizard step={ob.setup} />
  return (
    <SidebarProvider open={!mini} onOpenChange={o => { if (o === mini) toggleMini() }} className="h-svh min-h-0" style={{ '--sidebar-width': '14.5rem' } as CSSProperties}>
      <Sidebar route={route} onNavigate={navigate} />
      <SidebarInset className="min-h-0 min-w-0">
        {/* celular: o menu vira Sheet, aberto pelo botão do cabeçalho */}
        <header className="flex shrink-0 items-center gap-1 border-b bg-sidebar px-3 py-2 md:hidden">
          <SidebarTrigger aria-label="Abrir menu" aria-controls="app-navigation" />
          <Logo />
          <span className="ml-2 min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{title(route)}</span>
          <ThemeToggle />
          <ModeToggle />
          <EyeToggle />
        </header>
        {ob.tour && <Tour onDone={endTour} />}
        {/* pb-20: a barra de abas do celular fica por cima do fim da tela */}
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-4 pb-20 sm:p-6 md:pb-6">
          <ViewingAs />
          <UpdateBanner />
          {/* em Configurações o convite já aparece na seção Acompanhamento; sair de lá relê */}
          {route !== 'configuracoes' && <ConviteBanner />}
          {route === 'investimentos-resumo' ? <ResumoInvestimentos onOpenProventos={m => { setProvMonth(m); setRoute('proventos') }} onOpenCarteira={(cls?: string) => { setCarteiraClass(cls ?? null); setCarteiraItem(null); setRoute('carteira') }} onOpenImposto={() => setRoute('imposto')} onOpenNotas={() => setRoute('notas')} onOpenSettings={openSettings} /> : route === 'aportar' ? <Aportar onOpenCarteira={ticker => { navigate('carteira'); setCarteiraItem(ticker ? `b:${ticker}` : null) }} /> : route === 'inicio' ? <Inicio onNavigate={setRoute} /> : route === 'gastos-resumo' ? <ResumoGastos onOpenLancamentos={() => setRoute('lancamentos')} onOpenAssinaturas={() => setRoute('assinaturas')} onOpenSettings={openSettings} /> : route === 'lancamentos' ? <Lancamentos onOpenSettings={openSettings} /> : route === 'assinaturas' ? <Assinaturas onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'categorias' ? <Categorias onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'orcamento' ? <Orcamento onOpenLancamentos={() => setRoute('lancamentos')} onOpenSettings={openSettings} onOpenImposto={() => setRoute('imposto')} /> : route === 'carteira' ? <Carteira key={carteiraItem ?? carteiraClass ?? ''} initialClass={carteiraClass} initialItem={carteiraItem} onOpenSettings={openSettings} /> : route === 'notas' ? <Notas /> : route === 'proventos' ? <Proventos key={provMonth} initialMonth={provMonth} /> : route === 'imposto' ? <ImpostoIR /> : route === 'bens' ? <Bens onOpenCategorias={() => setRoute('categorias')} /> : route === 'pessoas' ? <Pessoas onOpen={(owner, name) => { openOn('orcamento'); actAs(owner, name) }} /> : route === 'configuracoes' ? <Configuracoes key={settingsAt} at={settingsAt} /> : (
            <>
              <h1 className="text-xl font-bold text-foreground">{title(route)}</h1>
              <div className="text-xs text-muted-foreground">Em construção.</div>
            </>
          )}
        </div>
      </SidebarInset>
      <TabBar route={route} onNavigate={navigate} />
    </SidebarProvider>
  )
}
