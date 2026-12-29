import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Bitcoin, ChartLine, Check, FileSpreadsheet, HousePlus, Landmark, ReceiptText, Target, Upload, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ImportarB3 } from '../pages/Configuracoes'
import { Binance } from '../pages/configuracoes/Binance'
import { OpenFinance } from '../pages/configuracoes/OpenFinance'
import { FontesRenda, ImportarOrcamento } from '../pages/configuracoes/OrcamentoConfig'
import { useData } from '../state/DataProvider'
import { useModules } from '../ui/prefs'
import type { Module } from '../ui/routes'
import { Logo } from '../ui/Sidebar'
import { TINT } from '../ui/palette'
import { setOnboarding, SETUP_STEPS } from './state'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Linhas } from '@/components/Linhas'
import { SettingRow } from '@/components/SettingRow'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

const STEPS = ['Você', 'Renda', 'Contas', 'Pronto']

const USES: { key: Module; icon: LucideIcon; title: string; text: string }[] = [
  { key: 'gastos', icon: ReceiptText, title: 'Meus gastos', text: 'Liga Gastos' },
  { key: 'orcamento', icon: Target, title: 'Orçamento', text: 'Liga Início' },
  { key: 'investimentos', icon: ChartLine, title: 'Investimentos', text: 'Liga Investimentos' },
  { key: 'bens', icon: HousePlus, title: 'Bens', text: 'Liga Bens' },
]

/** Escolhas de uso → módulos desligados (os não marcados). */
export const disabledFrom = (chosen: Module[]): Module[] => USES.map(u => u.key).filter(k => !chosen.includes(k))

type Conta = 'bancos' | 'binance' | 'b3' | 'orcamento'

/** Setup inicial em tela cheia: na conta nova. O passo fica gravado, então fechar o app no meio volta onde parou. */
export function Wizard({ step }: { step: number }) {
  const modules = useModules()
  const { gastos, data, orcamento } = useData()
  const [uses, setUses] = useState<Module[]>(() => USES.map(u => u.key).filter(k => !modules.disabled.includes(k)))
  const [tour, setTour] = useState(true)
  const [conta, setConta] = useState<Conta | null>(null)

  const go = (n: number) => setOnboarding({ setup: Math.max(0, Math.min(n, SETUP_STEPS - 1)) })
  const skip = () => go(step + 1)
  const finish = () => setOnboarding({ setup: null, tour })

  const salvarUsos = () => {
    if (!uses.length) return
    modules.set(disabledFrom(uses))
    go(1)
  }

  const banks = gastos.data.pluggyItems.length
  const binanceOk = data.cryptoBalances.length > 0
  const ok = <Badge variant="ok"><Check aria-hidden /><span className="max-sm:sr-only">Conectado</span></Badge>
  const contaRow = (k: Conta, icon: ReactNode, color: string, title: string, sub: string, done: boolean, body: ReactNode) => (
    <SettingRow key={k} icon={icon} color={color} title={title} sub={sub} badge={done && ok} open={conta === k} onToggle={() => setConta(conta === k ? null : k)}>{body}</SettingRow>
  )
  const H1 = 'text-kpi font-semibold tracking-tight'
  const P = 'mt-1 mb-5 text-sm text-muted-foreground'

  return (
    <div className="fixed inset-0 z-45 overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-8 sm:py-10">
        <div className="mb-5 flex items-end justify-between"><Logo className="text-3xl" /><span className="text-xs text-muted-foreground">{step + 1} de {SETUP_STEPS}</span></div>
        <ol className="mb-5 grid list-none grid-cols-4 gap-1.5 p-0" aria-label="Passos do setup">
          {STEPS.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined} aria-label={s} title={s} className={cn('h-1.25 rounded-full', i <= step ? 'bg-primary' : 'bg-muted-foreground/28')} />)}
        </ol>
        <Card className="gap-0 p-5 sm:p-7">
          {step === 0 && <>
            <h1 className={H1}>O que você quer acompanhar?</h1>
            <p className={P}>Escolha um ou mais. Dá para mudar depois.</p>
            <ToggleGroup type="multiple" value={uses} onValueChange={v => setUses(v as typeof uses)} rovingFocus={false} spacing={3} className="grid w-full grid-cols-2 items-stretch" aria-label="Como você quer usar">
              {USES.map(u => {
                const on = uses.includes(u.key)
                return (
                  <ToggleGroupItem key={u.key} value={u.key}
                    className="relative flex h-auto w-full min-w-0 shrink flex-col items-start justify-start gap-0 rounded-2xl p-4 text-left font-normal whitespace-normal ring-1 ring-input ring-inset hover:bg-accent hover:text-foreground data-[state=on]:bg-transparent data-[state=on]:text-foreground data-[state=on]:ring-2 data-[state=on]:ring-primary">
                    <u.icon aria-hidden className="mb-3 size-4.5" />
                    <b className="font-semibold">{u.title}</b>
                    <span className="text-xs text-muted-foreground">{u.text}</span>
                    {on && <span aria-hidden className="absolute top-3.5 right-3.5 grid size-4.5 place-items-center rounded-xs bg-primary text-primary-foreground"><Check className="size-3" /></span>}
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
            {uses.length === 0 && <div role="alert" className="mt-3 text-sm text-destructive">Escolha pelo menos um.</div>}
          </>}
          {step === 1 && <>
            <h1 className={H1}>Quanto você recebe?</h1>
            <p className={P}>O yield usa sua renda para montar o orçamento do mês.</p>
            <div className="[&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:p-0 [&_[data-slot=card]]:shadow-none">
              <FontesRenda />
            </div>
          </>}
          {step === 2 && <>
            <h1 className={H1}>Conecte suas contas</h1>
            <p className={P}>O yield só lê, nunca movimenta dinheiro.</p>
            <div>
              {contaRow('bancos', <Landmark aria-hidden />, TINT.azul, 'Bancos e cartões', banks ? `${banks} ${banks === 1 ? 'banco' : 'bancos'} pelo Open Finance` : 'Pelo Open Finance, de graça', banks > 0, <OpenFinance />)}
              {!modules.disabled.includes('investimentos') && <>
                {contaRow('binance', <Bitcoin aria-hidden />, TINT.ambar, 'Binance', 'Cripto, só leitura', binanceOk, <Binance />)}
                {contaRow('b3', <FileSpreadsheet aria-hidden />, TINT.turquesa, 'B3', 'Relatórios em .xlsx', false, <ImportarB3 />)}
              </>}
              {!modules.disabled.includes('orcamento') && contaRow('orcamento', <Upload aria-hidden />, TINT.violeta, 'Planilha de orçamento', 'Prefere não conectar? Importe um .csv', false, <ImportarOrcamento />)}
            </div>
          </>}
          {step === 3 && <>
            <h1 className={H1}>Tudo pronto</h1>
            <p className="mt-1 mb-2 text-sm text-muted-foreground">Seu yield ficou assim. Dá para mudar tudo em Configurações.</p>
            <Linhas items={[
              ['Acompanhar', USES.filter(u => !modules.disabled.includes(u.key)).map(u => u.title).join(', ')],
              ['Renda', orcamento.data.sources.length ? orcamento.data.sources.map(s => s.name).join(', ') : 'nenhuma ainda'],
              ['Contas', [banks ? `${banks} ${banks === 1 ? 'banco' : 'bancos'} pelo Open Finance` : null, binanceOk ? 'Binance conectada' : null].filter(Boolean).join(', ') || 'nenhuma ainda'],
            ]} />
            <Label className="flex items-center justify-between gap-3 border-t pt-4 font-normal">
              <span className="text-sm font-semibold">Mostrar um tour rápido<small className="mt-1 block text-xs font-normal text-muted-foreground">Uma parada em cada área do menu</small></span>
              <Switch checked={tour} onCheckedChange={setTour} />
            </Label>
          </>}

          <div className="mt-6 flex items-center gap-2.5">
            {step > 0 && <Button type="button" variant="ghost" onClick={() => go(step - 1)}>Voltar</Button>}
            <span className="flex-1" />
            {step > 0 && step < SETUP_STEPS - 1 && <Button type="button" variant="ghost" onClick={skip}>Pular</Button>}
            {step === 0 ? <Button type="button" disabled={!uses.length} onClick={salvarUsos}>Continuar</Button>
              : step < SETUP_STEPS - 1 ? <Button type="button" onClick={() => go(step + 1)}>Continuar</Button>
                : <Button type="button" onClick={finish}>Abrir o yield</Button>}
          </div>
        </Card>
      </div>
    </div>
  )
}
