import { Database, LayoutList, Link2, Lock, LogOut, Moon, RefreshCw, Search, ShieldCheck, TrendingUp, Upload, User, Users, Wallet, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useData } from '../state/DataProvider'
import { refreshLine } from './configuracoes/build'
import { AtualizacaoCard, isDesktop } from '../ui/Atualizacao'
import { useSession } from '../cloud/session'
import { supabase } from '../cloud/supabase'
import { Acompanhamento } from './configuracoes/Acompanhamento'
import { MeusDados } from './configuracoes/MeusDados'
import { FontesRenda, ImportarOrcamento } from './configuracoes/OrcamentoConfig'
import { Contas, OpenFinance } from './configuracoes/OpenFinance'
import { Binance } from './configuracoes/Binance'
import { Modulos } from './configuracoes/Modulos'
import { Aparencia } from './configuracoes/Aparencia'
import { BloqueioConfig } from './configuracoes/BloqueioConfig'
import { Perfil } from './configuracoes/Perfil'
import { useB3Import } from './configuracoes/useB3Import'
import { filterSections, savedSection, saveSection, SECTIONS, type SectionId } from './configuracoes/secoes'
import { useModules } from '../ui/prefs'
import { ROUTES } from '../ui/routes'
import { useViewMode } from '../ui/mode'
import { plural } from '../domain/text'
import { PageHeader } from '@/components/PageHeader'
import { SettingRow } from '@/components/SettingRow'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

const dayTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function ImportarB3() {
  const b3 = useB3Import()
  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Importar da B3</h2>
        <p className="mt-1 text-xs text-muted-foreground">Relatórios de Negociação, Proventos Recebidos, Movimentação e Posição (.xlsx) da Área do Investidor; a Posição também preenche o cadastro de empresas do IR. Dá para escolher vários de uma vez; o que já existe é pulado.</p>
      </div>
      <div>{b3.button('Escolher arquivos…', 'default')}</div>
      {b3.panel}
    </Card>
  )
}

function Cotacoes() {
  const { data, refreshing, refreshQuotesNow, lastRefresh } = useData()
  const yahooTimes = data.quotes.filter(q => q.source === 'yahoo').map(q => q.fetchedAt).sort()
  const lastQuote = yahooTimes[yahooTimes.length - 1]
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-muted-foreground">Yahoo Finance, atraso de ~15 min. Atualiza a cada 15 min.</span><Button size="sm" variant="ghost" disabled={refreshing} onClick={() => void refreshQuotesNow()}>{refreshing ? 'Atualizando…' : '↻ Atualizar agora'}</Button></div>
      <p className="text-xs text-muted-foreground">
        Última: {lastRefresh ? `${dayTime(lastRefresh.at)} · ${refreshLine(lastRefresh)}` : lastQuote ? dayTime(lastQuote) : 'nenhuma ainda'}
      </p>
    </div>
  )
}

const Privacidade = () => (
  <div className="flex flex-col gap-2 text-xs text-muted-foreground">
    <p>Tudo é guardado na sua conta do yield (Supabase, em São Paulo). A leitura dos bancos (Pluggy), da Binance e das cotações (Yahoo Finance, Banco Central) é feita pelo servidor, não por este aparelho.</p>
    <p>Se você tem um gestor, ele vê e edita os seus dados. Em Meus dados você baixa uma cópia de tudo ou apaga a conta.</p>
  </div>
)

const ICON: Record<SectionId, LucideIcon> = {
  perfil: User, conta: LogOut, acompanhamento: Users, meusdados: Database, bloqueio: Lock, aparencia: Moon, abas: LayoutList, contas: Link2, importar: Upload, renda: Wallet,
  cotacoes: TrendingUp, atualizacoes: RefreshCw, privacidade: ShieldCheck,
}
const GROUPS = [...new Set(SECTIONS.map(s => s.group))]

/** Página única: um card por grupo (Você, Dados, Recursos, App), cada ajuste numa linha que abre embaixo. `at`: seção pedida por um link de outra tela. */
export function Configuracoes({ at }: { at?: SectionId }) {
  const [open, setOpen] = useState<SectionId | null>(() => { if (at) saveSection(at); return at ?? savedSection() })
  const [query, setQuery] = useState('')
  const { data, gastos, binance, orcamento } = useData()
  const session = useSession()
  const modules = useModules()
  const simples = useViewMode() === 'simples'

  useEffect(() => { if (at) document.getElementById(`cfg-${at}`)?.scrollIntoView({ block: 'start' }) }, [at])

  const toggle = (id: SectionId) => { setOpen(o => (o === id ? null : id)); saveSection(id) }
  const tabs = ROUTES.flatMap(g => g.items)
  const banks = gastos.data.pluggyItems.map(i => i.label)
  const contasErro = Boolean(gastos.lastSyncResult?.errors.length || binance.error)

  const row: Record<SectionId, { sub: ReactNode; action?: string; right?: ReactNode; badge?: ReactNode; body?: () => ReactNode }> = {
    perfil: { sub: 'refazer o setup inicial ou rever o tour', action: 'Abrir', body: () => <Perfil /> },
    // sair apaga a sessão guardada; o useSession do main.tsx volta para o Login
    conta: { sub: session ? `conectado como ${session.name}` : 'sua conta no yield', right: <Button size="sm" variant="outline" onClick={() => void supabase.auth.signOut()}>Sair</Button> },
    acompanhamento: { sub: 'gestor que acompanha você, ou quem você acompanha', action: 'Abrir', body: () => <Acompanhamento /> },
    meusdados: { sub: 'baixar uma cópia de tudo ou apagar a conta', action: 'Abrir', body: () => <MeusDados /> },
    bloqueio: { sub: 'PIN, Face ID ou digital para abrir o yield neste aparelho', action: 'Abrir', body: () => session && <BloqueioConfig userId={session.userId} /> },
    aparencia: { sub: 'tema do app', right: <Aparencia /> },
    abas: { sub: `${tabs.filter(t => modules.enabled(t.module)).length} de ${tabs.length} abas aparecem no menu`, action: 'Escolher', body: () => <Modulos /> },
    contas: {
      sub: [banks.length ? banks.join(', ') : 'nenhum banco ainda', data.cryptoBalances.length && !binance.noKey ? 'Binance' : null].filter(Boolean).join(' · '),
      action: 'Gerenciar', body: () => <><OpenFinance /><Binance /><Contas /></>,
      badge: contasErro && <Badge variant="outline" className="border-destructive/40 text-destructive">erro</Badge>,
    },
    importar: { sub: 'B3 (.xlsx da Área do Investidor) e orçamento (CSV)', action: 'Importar', body: () => <><ImportarB3 /><ImportarOrcamento /></> },
    renda: { sub: orcamento.data.sources.length ? plural(orcamento.data.sources.length, 'fonte de renda', 'fontes de renda') : 'nenhuma fonte de renda ainda', action: 'Editar', body: () => <FontesRenda /> },
    cotacoes: { sub: 'bolsa, cripto e dólar a cada 15 min', action: 'Ver', body: () => <Cotacoes /> },
    atualizacoes: { sub: 'versão nova do app pelo GitHub', action: 'Ver', body: () => <AtualizacaoCard /> },
    privacidade: { sub: 'onde ficam os seus dados', action: 'Ver', body: () => <Privacidade /> },
  }

  const shown = filterSections(query).filter(s => s.id !== (isDesktop ? 'bloqueio' : 'atualizacoes')) // na web o deploy já atualiza; o bloqueio é do celular e do navegador
    // no simples os ajustes técnicos só aparecem pela busca, para nada ficar inalcançável
    .filter(s => !simples || query.trim() !== '' || !['cotacoes', 'atualizacoes', 'privacidade', 'abas'].includes(s.id))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Configurações" subtitle="conta, dados conectados e o app" className="mb-0" actions={
        <div className="relative flex w-full sm:w-56">
          <Search size={14} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-7 text-sm" type="search" placeholder="Buscar ajuste…" aria-label="Buscar ajuste" value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && shown[0]) { setOpen(shown[0].id); saveSection(shown[0].id) } if (e.key === 'Escape') setQuery('') }} />
        </div>
      } />
      {shown.length === 0 && <p className="text-sm text-muted-foreground">Nada encontrado</p>}
      {GROUPS.map(g => {
        const items = shown.filter(s => s.group === g)
        if (!items.length) return null
        return (
          <Card key={g} className="gap-3 p-4" aria-label={g} role="region">
            <h2 className="text-sm font-semibold text-foreground">{g}</h2>
            <div>
              {items.map(s => {
                const r = row[s.id], Icon = ICON[s.id]
                return (
                  <SettingRow key={s.id} id={`cfg-${s.id}`} icon={<Icon aria-hidden />} title={s.label} sub={r.sub} badge={r.badge} right={r.right}
                    action={r.action} open={open === s.id} onToggle={() => toggle(s.id)}>
                    {open === s.id && r.body?.()}
                  </SettingRow>
                )
              })}
            </div>
          </Card>
        )
      })}
    </div>
  )
}
