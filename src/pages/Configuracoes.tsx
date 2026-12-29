import { Database, FileSpreadsheet, Layers, Link, ListChecks, Lock, Palette, RefreshCw, Search, ShieldCheck, TrendingUp, User, Users, Wallet, type LucideIcon } from 'lucide-react'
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
import { Aparencia, useAparenciaResumo } from './configuracoes/Aparencia'
import { BloqueioConfig } from './configuracoes/BloqueioConfig'
import { Perfil } from './configuracoes/Perfil'
import { useB3Import } from './configuracoes/useB3Import'
import { filterSections, savedSection, saveSection, SECTIONS, type SectionId } from './configuracoes/secoes'
import { useModules } from '../ui/prefs'
import { ROUTES } from '../ui/routes'
import { useViewMode } from '../ui/mode'
import { plural } from '../domain/text'
import { TINT } from '../ui/palette'
import { readLock } from '../ui/pin'
import { PageHeader } from '@/components/PageHeader'
import { SettingItem, SettingRow } from '@/components/SettingRow'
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
      <div>{b3.button('Escolher arquivos', 'default')}</div>
      {b3.panel}
    </Card>
  )
}

function Cotacoes() {
  const { data, refreshing, refreshQuotesNow, lastRefresh } = useData()
  const yahooTimes = data.quotes.filter(q => q.source === 'yahoo').map(q => q.fetchedAt).sort()
  const lastQuote = yahooTimes[yahooTimes.length - 1]
  return (
    <SettingItem title="Atualizar preços" sub={<>Última vez: {lastRefresh ? `${dayTime(lastRefresh.at)}, ${refreshLine(lastRefresh)}` : lastQuote ? dayTime(lastQuote) : 'nenhuma ainda'}. Yahoo Finance, com atraso de uns 15 min.</>}>
      <Button size="sm" variant="outline" disabled={refreshing} onClick={() => void refreshQuotesNow()}>{refreshing ? 'Atualizando…' : 'Atualizar'}</Button>
    </SettingItem>
  )
}

const Privacidade = () => (
  <div className="flex flex-col gap-2 text-sm text-muted-foreground">
    <p>Tudo é guardado na sua conta do yield (Supabase, em São Paulo). A leitura dos bancos (Pluggy), da Binance e das cotações (Yahoo Finance, Banco Central) é feita pelo servidor, não por este aparelho.</p>
    <p>Se você tem um gestor, ele vê e edita os seus dados. Em Meus dados você baixa uma cópia de tudo ou apaga a conta.</p>
  </div>
)

const ICON: Record<SectionId, LucideIcon> = {
  perfil: ListChecks, conta: User, acompanhamento: Users, meusdados: Database, bloqueio: Lock, aparencia: Palette, abas: Layers, contas: Link, importar: FileSpreadsheet, renda: Wallet,
  cotacoes: TrendingUp, atualizacoes: RefreshCw, privacidade: ShieldCheck,
}
const COR: Record<string, string> = { Você: TINT.azul, Dados: TINT.turquesa, App: TINT.violeta }
const GROUPS = [...new Set(SECTIONS.map(s => s.group))]

/** Página única: um card por grupo (Você, Dados, App), cada ajuste numa linha que abre embaixo. `at`: seção pedida por um link de outra tela. */
export function Configuracoes({ at }: { at?: SectionId }) {
  const [open, setOpen] = useState<SectionId | null>(() => { if (at) saveSection(at); return at ?? savedSection() })
  const [query, setQuery] = useState('')
  const { data, gastos, binance, orcamento } = useData()
  const session = useSession()
  const modules = useModules()
  const simples = useViewMode() === 'simples'
  const aparencia = useAparenciaResumo()

  useEffect(() => { if (at) document.getElementById(`cfg-${at}`)?.scrollIntoView({ block: 'start' }) }, [at])

  const toggle = (id: SectionId) => { setOpen(o => (o === id ? null : id)); saveSection(id) }
  const tabs = ROUTES.flatMap(g => g.items)
  const banks = gastos.data.pluggyItems.map(i => i.label)
  const contasErro = Boolean(gastos.lastSyncResult?.errors.length || binance.error)

  const row: Record<SectionId, { sub: ReactNode; badge?: ReactNode; body: () => ReactNode }> = {
    perfil: { sub: 'Refazer ou rever o tour', body: () => <Perfil /> },
    // sair apaga a sessão guardada; o useSession do main.tsx volta para o Login
    conta: { sub: session?.name ?? 'Sua conta no yield', body: () => <SettingItem title={session?.name ?? 'Sua conta'} sub="Sair apaga o acesso só deste aparelho."><Button size="sm" variant="outline" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sair</Button></SettingItem> },
    acompanhamento: { sub: 'Quem acompanha você, ou quem você acompanha', body: () => <Acompanhamento /> },
    meusdados: { sub: 'Baixar ou apagar', body: () => <MeusDados /> },
    bloqueio: { sub: session && readLock(session.userId) ? 'Ligado neste aparelho' : 'Desligado', body: () => session && <BloqueioConfig userId={session.userId} /> },
    aparencia: { sub: aparencia, body: () => <Aparencia /> },
    abas: { sub: `${tabs.filter(t => modules.enabled(t.module)).length} de ${tabs.length} ligadas`, body: () => <Modulos /> },
    contas: {
      sub: [banks.length ? banks.join(', ') : 'Nenhum banco ainda', data.cryptoBalances.length && !binance.noKey ? 'Binance' : null].filter(Boolean).join(', '),
      body: () => <><OpenFinance /><Binance /><Contas /></>,
      badge: contasErro && <Badge variant="erro">erro</Badge>,
    },
    importar: { sub: 'B3 e planilhas', body: () => <><ImportarB3 /><ImportarOrcamento /></> },
    renda: { sub: orcamento.data.sources.length ? plural(orcamento.data.sources.length, 'fonte de renda', 'fontes de renda') : 'Nenhuma fonte de renda ainda', body: () => <FontesRenda /> },
    cotacoes: { sub: 'Bolsa, cripto e dólar a cada 15 min', body: () => <Cotacoes /> },
    atualizacoes: { sub: 'Versão nova do app', body: () => <AtualizacaoCard /> },
    privacidade: { sub: 'Onde ficam os seus dados', body: () => <Privacidade /> },
  }

  const shown = filterSections(query).filter(s => s.id !== (isDesktop ? 'bloqueio' : 'atualizacoes')) // na web o deploy já atualiza; o bloqueio é do celular e do navegador
    // no simples os ajustes técnicos só aparecem pela busca, para nada ficar inalcançável
    .filter(s => !simples || query.trim() !== '' || !['cotacoes', 'atualizacoes', 'privacidade', 'abas'].includes(s.id))

  return (
    <>
      <PageHeader title="Configurações" />
      <div className="relative">
        <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="bg-card pl-10" type="search" placeholder="Buscar um ajuste" aria-label="Buscar ajuste" value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && shown[0]) { setOpen(shown[0].id); saveSection(shown[0].id) } if (e.key === 'Escape') setQuery('') }} />
      </div>
      {shown.length === 0 && <p className="text-sm text-muted-foreground">Nenhum ajuste com esse nome.</p>}
      {GROUPS.map(g => {
        const items = shown.filter(s => s.group === g)
        if (!items.length) return null
        return (
          <Card key={g} className="gap-1.5" aria-label={g} role="region">
            <h2 className="text-base font-semibold">{g}</h2>
            <div>
              {items.map(s => {
                const r = row[s.id], Icon = ICON[s.id]
                return (
                  <SettingRow key={s.id} id={`cfg-${s.id}`} icon={<Icon aria-hidden />} color={COR[g]} title={s.label} sub={r.sub} badge={r.badge} open={open === s.id} onToggle={() => toggle(s.id)}>
                    {open === s.id && r.body()}
                  </SettingRow>
                )
              })}
            </div>
          </Card>
        )
      })}
    </>
  )
}
