import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Logo, Sidebar } from './ui/Sidebar'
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
import { moduleOf, ROUTES, type Route } from './ui/routes'
import { useModules, useSidebarMini } from './ui/prefs'
import { EyeToggle, useHideValues } from './ui/HideValues'
import { ThemeToggle } from './ui/theme'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { UpdateBanner } from './ui/Atualizacao'
import { scoped } from './profiles/active'
import { useProfiles } from './profiles/Gate'
import { DEFAULT_NAME, firstName, LEGACY_ID } from './profiles/profiles'
import { useData } from './state/DataProvider'
import { setOnboarding, useOnboarding } from './onboarding/state'
import { Wizard } from './onboarding/Wizard'
import { Tour } from './onboarding/Tour'
import type { SectionId } from './pages/configuracoes/secoes'

const TITLES = Object.fromEntries(
  ROUTES.flatMap(p => p.items).map(i => [i.route, i.label]),
) as Record<Route, string>

export default function App() {
  // abre na última tela usada; storage pode falhar (modo privado, dados limpos) e aí cai no Início
  const [route, setRoute] = useState<Route>(() => {
    try {
      const saved = localStorage.getItem(scoped('yield.route'))
      return ROUTES.some(g => g.items.some(i => i.route === saved)) ? (saved as Route) : 'orcamento'
    } catch { return 'orcamento' }
  })
  useEffect(() => { try { localStorage.setItem(scoped('yield.route'), route) } catch { /* sem storage, só não lembra */ } }, [route])
  // módulo desligado em Configurações: a tela dele sai do menu e o app vai para a primeira tela de um módulo ligado
  const { enabled } = useModules()
  useEffect(() => {
    if (!enabled(moduleOf(route))) setRoute(ROUTES.flatMap(g => g.items).find(i => i.module && enabled(i.module))?.route ?? 'configuracoes')
  }, [route, enabled])
  const { profile, profiles, save } = useProfiles()
  const owner = useData().gastos.data.ownerNames[0]?.trim()
  useEffect(() => {
    // perfil de quem já usava o app: na primeira abertura com perfis, ganha o nome do titular do Open Finance (só uma vez)
    try { if (profile.id !== LEGACY_ID || localStorage.getItem('yield.perfilNomeado')) return; localStorage.setItem('yield.perfilNomeado', '1') } catch { return }
    if (profile.name === DEFAULT_NAME && owner) void save({ version: 1, profiles: profiles.map(p => (p.id === LEGACY_ID ? { ...p, name: firstName(owner) } : p)) }).catch(() => {})
  }, [profile, profiles, save, owner])
  const [provMonth, setProvMonth] = useState('') // mês clicado no Resumo, para Proventos abrir filtrado
  const [carteiraClass, setCarteiraClass] = useState<string | null>(null) // classe clicada no Resumo, para a Carteira abrir nela
  const [settingsAt, setSettingsAt] = useState<SectionId>() // seção pedida por um link "Configurações" de outra tela
  const { mini, toggle: toggleMini } = useSidebarMini()
  useHideValues() // o olhinho vale para o app todo: ligar ou desligar redesenha as telas com os valores ocultos ou não
  const openSettings = (at?: SectionId) => { setSettingsAt(at); setRoute('configuracoes') }
  const navigate = (next: Route) => { setSettingsAt(undefined); setProvMonth(''); setCarteiraClass(null); setRoute(next) }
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
          <span className="ml-2 min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{TITLES[route]}</span>
          <ThemeToggle />
          <EyeToggle />
        </header>
        {ob.tour && <Tour onDone={endTour} />}
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-4 sm:p-6">
          <UpdateBanner />
          {route === 'investimentos-resumo' ? <ResumoInvestimentos onOpenProventos={m => { setProvMonth(m); setRoute('proventos') }} onOpenCarteira={(cls?: string) => { setCarteiraClass(cls ?? null); setRoute('carteira') }} onOpenImposto={() => setRoute('imposto')} onOpenNotas={() => setRoute('notas')} onOpenSettings={openSettings} /> : route === 'gastos-resumo' ? <ResumoGastos onOpenLancamentos={() => setRoute('lancamentos')} onOpenAssinaturas={() => setRoute('assinaturas')} onOpenSettings={openSettings} /> : route === 'lancamentos' ? <Lancamentos onOpenSettings={openSettings} /> : route === 'assinaturas' ? <Assinaturas onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'categorias' ? <Categorias onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'orcamento' ? <Orcamento onOpenGastos={() => setRoute('gastos-resumo')} onOpenSettings={openSettings} onOpenImposto={() => setRoute('imposto')} /> : route === 'carteira' ? <Carteira key={carteiraClass ?? ''} initialClass={carteiraClass} onOpenSettings={openSettings} /> : route === 'notas' ? <Notas /> : route === 'proventos' ? <Proventos key={provMonth} initialMonth={provMonth} /> : route === 'imposto' ? <ImpostoIR /> : route === 'bens' ? <Bens onOpenCategorias={() => setRoute('categorias')} /> : route === 'configuracoes' ? <Configuracoes key={settingsAt} at={settingsAt} /> : (
            <>
              <h1 className="text-xl font-bold text-foreground">{TITLES[route]}</h1>
              <div className="text-xs text-muted-foreground">Em construção.</div>
            </>
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
