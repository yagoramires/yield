import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Bitcoin, CalendarRange, Car, ChartLine, Check, FileSpreadsheet, Flag, Landmark, ReceiptText, Upload, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ImportarB3 } from '../pages/Configuracoes'
import { Binance } from '../pages/configuracoes/Binance'
import { OpenFinance } from '../pages/configuracoes/OpenFinance'
import { FontesRenda, ImportarOrcamento } from '../pages/configuracoes/OrcamentoConfig'
import { PinConfig } from '../pages/configuracoes/PinConfig'
import { useProfiles } from '../profiles/Gate'
import { ProfileForm } from '../profiles/ProfileForm'
import { useData } from '../state/DataProvider'
import { useModules } from '../ui/prefs'
import { labelsOf, type Module } from '../ui/routes'
import { setOnboarding, SETUP_STEPS } from './state'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SettingRow } from '@/components/SettingRow'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

const STEPS = ['Você', 'Renda', 'Contas', 'Pronto']

const USES: { key: Module; icon: LucideIcon; title: string; text: string }[] = [
  { key: 'gastos', icon: ReceiptText, title: 'Meus gastos', text: 'Ver para onde vai o dinheiro, mês a mês' },
  { key: 'orcamento', icon: CalendarRange, title: 'Orçamento', text: 'Planejar ganhos, custos, metas e reserva' },
  { key: 'investimentos', icon: ChartLine, title: 'Investimentos', text: 'Carteira, proventos e imposto de renda' },
  { key: 'bens', icon: Car, title: 'Bens', text: 'Imóveis e veículos, financiamentos e patrimônio' },
]

/** Escolhas de uso → módulos desligados (os não marcados). */
export const disabledFrom = (chosen: Module[]): Module[] => USES.map(u => u.key).filter(k => !chosen.includes(k))

type Conta = 'bancos' | 'binance' | 'b3' | 'orcamento'

/** Setup inicial em tela cheia: na instalação nova e em cada perfil criado. O passo fica gravado, então fechar o app no meio volta onde parou. */
export function Wizard({ step }: { step: number }) {
  const { profile, profiles, save, hasPin } = useProfiles()
  const modules = useModules()
  const { gastos, data, orcamento } = useData()
  const [uses, setUses] = useState<Module[]>(() => USES.map(u => u.key).filter(k => !modules.disabled.includes(k)))
  const [tour, setTour] = useState(true)
  const [conta, setConta] = useState<Conta | null>(null)

  const go = (n: number) => setOnboarding({ setup: Math.max(0, Math.min(n, SETUP_STEPS - 1)) })
  const skip = () => go(step + 1)
  const finish = () => setOnboarding({ setup: null, tour })

  const others = profiles.filter(p => p.id !== profile.id)
  const salvarPerfil = async (v: { name: string; color: string; avatar: string | null }) => {
    if (!uses.length) return
    await save({ version: 1, profiles: profiles.map(p => (p.id === profile.id ? { ...p, ...v } : p)) })
    modules.set(disabledFrom(uses))
    go(1)
  }

  const banks = gastos.data.pluggyItems.length
  const binanceOk = data.cryptoBalances.length > 0
  const ok = <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary"><Check aria-hidden /> Conectado</Badge>
  const contaRow = (k: Conta, icon: ReactNode, title: string, sub: string, action: string, done: boolean, body: ReactNode) => (
    <SettingRow key={k} icon={icon} title={title} sub={sub} badge={done && ok} action={action} open={conta === k} onToggle={() => setConta(conta === k ? null : k)}>{body}</SettingRow>
  )
  const H1 = 'text-xl font-bold tracking-tight text-foreground sm:text-kpi'
  const P = 'mt-1 mb-5 text-sm leading-normal text-muted-foreground'

  return (
    <div className="fixed inset-0 z-45 overflow-y-auto bg-background bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_7%,transparent),transparent_60%)]">
      <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-3 py-6 sm:py-10">
        <Card className="gap-0 p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground" aria-hidden>y</span>
            <b className="text-sm font-semibold text-foreground">yield</b>
            <span className="ml-auto text-xs text-muted-foreground">passo {step + 1} de {SETUP_STEPS}</span>
          </div>
          <ol className="mb-6 grid list-none grid-cols-4 gap-2 p-0" aria-label="Passos do setup">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined} className={cn('flex flex-col gap-1.5 text-2xs', i === step ? 'text-foreground' : 'text-muted-foreground')}>
                <span className={cn('h-1 rounded-full', i < step ? 'bg-primary/50' : i === step ? 'bg-primary' : 'bg-muted')} aria-hidden />
                {s}
              </li>
            ))}
          </ol>

          {step === 0 && <>
            <h1 className={H1}>Vamos começar</h1>
            <p className={P}>Como a gente te chama? O PIN é opcional: serve para quando mais alguém usa este computador.</p>
            <div className="flex flex-col gap-4">
              <ProfileForm id="wz-perfil" initial={profile} others={others} submitLabel="Continuar" actions={false} onSubmit={salvarPerfil} />
              <PinConfig />
              <div>
                <h2 className="mb-1 text-sm font-semibold text-foreground">O que você quer acompanhar?</h2>
                <p className="mb-2.5 text-xs text-muted-foreground">Escolha um ou mais. Cada escolha liga as abas do menu correspondentes.</p>
                <ToggleGroup type="multiple" value={uses} onValueChange={v => setUses(v as typeof uses)} rovingFocus={false} spacing={2} className="grid w-full grid-cols-1 items-stretch gap-2 sm:grid-cols-2" aria-label="Como você quer usar">
                  {USES.map(u => {
                    const on = uses.includes(u.key)
                    return (
                      <ToggleGroupItem key={u.key} value={u.key}
                        className={cn('flex h-auto w-full shrink items-start justify-start gap-2.5 rounded-lg border bg-card p-3 text-left font-normal whitespace-normal hover:bg-accent hover:text-foreground',
                          on && 'border-primary data-[state=on]:bg-primary/8 data-[state=on]:text-foreground')}>
                        <u.icon size={18} aria-hidden className={cn('mt-0.5 size-4.5 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} />
                        <span className="min-w-0 flex-1">
                          <b className="block font-semibold text-foreground">{u.title}</b>
                          <span className="block text-xs leading-snug text-muted-foreground">{u.text}</span>
                          <span className="block text-2xs leading-snug text-muted-foreground/70">{labelsOf(u.key).join(' · ')}</span>
                        </span>
                        <span aria-hidden className={cn('grid size-4.5 shrink-0 place-items-center rounded-sm border-[1.5px] border-input', on && 'border-primary bg-primary text-primary-foreground')}>{on && <Check className="size-3" />}</span>
                      </ToggleGroupItem>
                    )
                  })}
                </ToggleGroup>
                {uses.length === 0 && <div role="alert" className="mt-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">Escolha pelo menos um.</div>}
              </div>
            </div>
          </>}
          {step === 1 && <>
            <h1 className={H1}>Quanto você recebe?</h1>
            <p className={P}>Conte sua renda (salário, PJ, MEI ou um valor fixo) para o Yield montar o orçamento do mês. Dá para fazer depois, em Configurações › Renda e orçamento.</p>
            <div className="[&_[data-slot=card]]:border-0 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:p-0 [&_[data-slot=card]]:shadow-none">
              <FontesRenda />
            </div>
            {orcamento.data.sources.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{orcamento.data.sources.length === 1 ? '1 fonte de renda salva' : `${orcamento.data.sources.length} fontes de renda salvas`}.</p>}
          </>}
          {step === 2 && <>
            <h1 className={H1}>Conecte suas contas</h1>
            <p className={P}>O Yield puxa os gastos e os investimentos sozinho, só lendo: nunca movimenta dinheiro. Dá para fazer depois, em Configurações.</p>
            <div>
              {contaRow('bancos', <Landmark aria-hidden />, 'Bancos e cartões', banks ? `${banks} ${banks === 1 ? 'banco' : 'bancos'} pelo Open Finance` : 'pelo Open Finance (Meu Pluggy), de graça', 'Conectar', banks > 0, <OpenFinance />)}
              {!modules.disabled.includes('investimentos') && <>
                {contaRow('binance', <Bitcoin aria-hidden />, 'Binance', 'cripto · só leitura', 'Conectar', binanceOk, <Binance />)}
                {contaRow('b3', <FileSpreadsheet aria-hidden />, 'B3', 'relatórios da Área do Investidor (.xlsx)', 'Importar', false, <ImportarB3 />)}
              </>}
              {!modules.disabled.includes('orcamento') && contaRow('orcamento', <Upload aria-hidden />, 'Planilha de orçamento', 'prefere não conectar? importe um CSV', 'Importar', false, <ImportarOrcamento />)}
            </div>
          </>}
          {step === 3 && <>
            <h1 className={H1}>Tudo pronto, {profile.name}</h1>
            <p className={P}>Seu Yield ficou assim. Dá para mudar qualquer coisa em Configurações.</p>
            <div className="divide-y rounded-lg border">
              {[
                ['Perfil', `${profile.name} · ${hasPin ? 'com PIN' : 'sem PIN'}`],
                ['Abas', USES.filter(u => !modules.disabled.includes(u.key)).map(u => u.title).join(', ')],
                ['Renda', orcamento.data.sources.length ? orcamento.data.sources.map(s => s.name).join(', ') : 'Nenhuma ainda'],
                ['Contas', [banks ? `${banks} ${banks === 1 ? 'banco' : 'bancos'} pelo Open Finance` : null, binanceOk ? 'Binance conectada' : null].filter(Boolean).join(' · ') || 'Nenhuma ainda'],
              ].map(([k, v]) => (
                <div key={k} className="min-w-0 px-3 py-2.5 text-sm"><b className="font-semibold text-foreground">{k}</b><div className="text-xs text-muted-foreground">{v}</div></div>
              ))}
            </div>
            <Label className="mt-4 flex items-center justify-between gap-2.5 text-xs font-normal">
              <span>Mostrar um tour rápido pelo app<small className="block text-2xs text-muted-foreground">3 paradas: Orçamento, Lançamentos e Carteira</small></span>
              <Switch checked={tour} onCheckedChange={setTour} />
            </Label>
          </>}

          <div className="mt-6 flex items-center gap-2">
            {step > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => go(step - 1)}>Voltar</Button>}
            <span className="flex-1" />
            {step > 0 && step < SETUP_STEPS - 1 && <Button type="button" variant="ghost" size="sm" onClick={skip}>Pular</Button>}
            {step === 0 ? <Button type="submit" form="wz-perfil" size="sm" disabled={!uses.length}>Continuar</Button>
              : step < SETUP_STEPS - 1 ? <Button type="button" size="sm" onClick={() => go(step + 1)}>Continuar</Button>
                : <Button type="button" size="sm" onClick={finish}>Abrir o yield</Button>}
          </div>
          <p className="mt-4 flex items-center gap-2 border-t pt-3 text-2xs text-muted-foreground"><Flag size={13} aria-hidden /> Tudo aqui dá para mudar depois em Configurações.</p>
        </Card>
      </div>
    </div>
  )
}
