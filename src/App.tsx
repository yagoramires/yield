import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './ui/Sidebar'
import { Carteira } from './pages/Carteira'
import { Notas } from './pages/Notas'
import { Imposto } from './pages/Imposto'
import { Proventos } from './pages/Proventos'
import { Declaracao } from './pages/Declaracao'
import { Configuracoes } from './pages/Configuracoes'
import { ResumoGastos } from './pages/ResumoGastos'
import { ResumoInvestimentos } from './pages/ResumoInvestimentos'
import { Lancamentos } from './pages/Lancamentos'
import { Assinaturas } from './pages/Assinaturas'
import { Categorias } from './pages/Categorias'
import { Orcamento } from './pages/Orcamento'
import { Bens } from './pages/Bens'
import { Pessoas } from './pages/Pessoas'
import { openOn, useActingOwner, ViewingAs } from './cloud/actingOwner'
import { gestorOnly, moduleOf, ROUTES, visibleRoutes, type Route } from './ui/routes'
import { useModules } from './ui/prefs'
import { EyeToggle, useHideValues } from './ui/HideValues'
import { ThemeToggle } from './ui/theme'
import { ModeToggle, useViewMode } from './ui/mode'
import { UpdateBanner } from './ui/Atualizacao'
import { setOnboarding, useOnboarding } from './onboarding/state'
import { Wizard } from './onboarding/Wizard'
import { Tour } from './onboarding/Tour'
import type { SectionId } from './pages/configuracoes/secoes'

const TITLES = Object.fromEntries(
  ROUTES.flatMap(p => p.items).flatMap(i => (i.route ? [[i.route, i.label]] : [])),
) as Record<Route, string>

export default function App() {
  // abre na última tela usada; storage pode falhar (modo privado, dados limpos) e aí cai na Carteira
  const [route, setRoute] = useState<Route>(() => {
    try {
      const saved = localStorage.getItem('yield.route')
      return ROUTES.some(g => g.items.some(i => i.route === saved && !i.disabled)) ? (saved as Route) : 'carteira'
    } catch { return 'carteira' }
  })
  useEffect(() => { try { localStorage.setItem('yield.route', route) } catch { /* sem storage, só não lembra */ } }, [route])
  // módulo desligado em Configurações: a tela dele sai do menu e o app vai para a primeira tela de um módulo ligado
  const { enabled } = useModules()
  const { actAs, isGestor } = useActingOwner()
  const mode = useViewMode()
  // Pessoas (guardada como última tela) some para quem não é gestor; null: ainda lendo, não manda embora quem é
  useEffect(() => {
    if (!enabled(moduleOf(route)) || (gestorOnly(route) && isGestor === false)) setRoute(ROUTES.find(g => g.module && enabled(g.module))?.items[0].route ?? 'configuracoes')
  }, [route, enabled, isGestor])
  // trocou para o modo simples numa tela que ele não tem: vai para a primeira do menu
  useEffect(() => {
    const items = visibleRoutes(mode, isGestor === true).filter(g => enabled(g.module)).flatMap(g => g.items)
    if (items.length && !items.some(i => i.route === route)) setRoute(items[0].route ?? 'configuracoes')
  }, [mode, route, enabled, isGestor])
  const [provMonth, setProvMonth] = useState('') // mês clicado no Resumo, para Proventos abrir filtrado
  const [carteiraClass, setCarteiraClass] = useState<string | null>(null) // classe clicada no Resumo, para a Carteira abrir nela
  const [settingsAt, setSettingsAt] = useState<SectionId>() // seção pedida por um link "Configurações" de outra tela
  const [menuOpen, setMenuOpen] = useState(false)
  useHideValues() // o olhinho vale para o app todo: ligar ou desligar redesenha as telas com os valores ocultos ou não
  const openSettings = (at?: SectionId) => { setSettingsAt(at); setRoute('configuracoes') }
  const navigate = (next: Route) => { setSettingsAt(undefined); setProvMonth(''); setCarteiraClass(null); setRoute(next); setMenuOpen(false) }
  const ob = useOnboarding()
  const endTour = useCallback(() => setOnboarding({ tour: false }), [])
  // setup inicial no lugar do app
  if (ob.setup !== null) return <Wizard step={ob.setup} />
  return (
    <div className="app">
      <header className="mobile-header">
        <div className="logo">yield<b>.</b></div>
        <span className="t2">{TITLES[route]}</span>
        <ThemeToggle />
        <ModeToggle />
        <EyeToggle />
        <button className="b ghost" aria-controls="app-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Fechar menu' : 'Menu'}</button>
      </header>
      <Sidebar route={route} onNavigate={navigate} open={menuOpen} />
      {ob.tour && <Tour onDone={endTour} />}
      <main className="main">
        <ViewingAs />
        <UpdateBanner />
        {route === 'investimentos-resumo' ? <ResumoInvestimentos onOpenProventos={m => { setProvMonth(m); setRoute('proventos') }} onOpenCarteira={(cls?: string) => { setCarteiraClass(cls ?? null); setRoute('carteira') }} onOpenImposto={() => setRoute('imposto')} onOpenNotas={() => setRoute('notas')} onOpenSettings={openSettings} /> : (route === 'gastos-resumo' || route === 'inicio') ? <ResumoGastos onOpenLancamentos={() => setRoute('lancamentos')} onOpenAssinaturas={() => setRoute('assinaturas')} onOpenSettings={openSettings} /> : route === 'lancamentos' ? <Lancamentos onOpenSettings={openSettings} /> : route === 'assinaturas' ? <Assinaturas onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'categorias' ? <Categorias onOpenLancamentos={() => setRoute('lancamentos')} /> : route === 'orcamento' ? <Orcamento onOpenGastos={() => setRoute('gastos-resumo')} onOpenSettings={openSettings} /> : route === 'carteira' ? <Carteira key={carteiraClass ?? ''} initialClass={carteiraClass} onOpenSettings={openSettings} /> : route === 'notas' ? <Notas /> : route === 'proventos' ? <Proventos key={provMonth} initialMonth={provMonth} /> : route === 'imposto' ? <Imposto /> : route === 'declaracao' ? <Declaracao /> : route === 'bens' ? <Bens onOpenCategorias={() => setRoute('categorias')} /> : route === 'pessoas' ? <Pessoas onOpen={(owner, name) => { openOn('orcamento'); actAs(owner, name) }} /> : route === 'configuracoes' ? <Configuracoes key={settingsAt} at={settingsAt} /> : (
          <>
            <h1>{TITLES[route]}</h1>
            <div className="muted">Em construção.</div>
          </>
        )}
      </main>
    </div>
  )
}
