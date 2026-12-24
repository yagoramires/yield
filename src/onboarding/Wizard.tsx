import { CalendarRange, Car, ChartLine, Check, ReceiptText, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { ImportarB3 } from '../pages/Configuracoes'
import { Binance } from '../pages/configuracoes/Binance'
import { OpenFinance } from '../pages/configuracoes/OpenFinance'
import { ImportarOrcamento } from '../pages/configuracoes/OrcamentoConfig'
import { PinConfig } from '../pages/configuracoes/PinConfig'
import { useProfiles } from '../profiles/Gate'
import { ProfileForm } from '../profiles/ProfileForm'
import { useData } from '../state/DataProvider'
import { useModules } from '../ui/prefs'
import { ROUTES, type Module } from '../ui/routes'
import { setOnboarding, SETUP_STEPS } from './state'

const STEPS = [
  { t: 'Seu perfil', d: 'nome, foto e PIN' },
  { t: 'Como você quer usar', d: 'abas do menu' },
  { t: 'Conectar contas', d: 'bancos e arquivos' },
  { t: 'Pronto', d: 'resumo' },
]

const USES: { key: Module; icon: LucideIcon; title: string; text: string }[] = [
  { key: 'gastos', icon: ReceiptText, title: 'Meus gastos', text: 'Ver para onde vai o dinheiro, mês a mês' },
  { key: 'orcamento', icon: CalendarRange, title: 'Orçamento', text: 'Planejar ganhos, custos, metas e reserva' },
  { key: 'investimentos', icon: ChartLine, title: 'Investimentos', text: 'Carteira, proventos e imposto de renda' },
  { key: 'bens', icon: Car, title: 'Bens', text: 'Imóveis e veículos, financiamentos e patrimônio' },
]
const tabsOf = (m: Module) => ROUTES.find(g => g.module === m)?.items.map(i => i.label) ?? []

/** Escolhas de uso → módulos desligados (os não marcados). */
export const disabledFrom = (chosen: Module[]): Module[] => USES.map(u => u.key).filter(k => !chosen.includes(k))

/** Setup inicial em tela cheia: na instalação nova e em cada perfil criado. O passo fica gravado, então fechar o app no meio volta onde parou. */
export function Wizard({ step }: { step: number }) {
  const { profile, profiles, save, hasPin } = useProfiles()
  const modules = useModules()
  const { gastos, data } = useData()
  const [uses, setUses] = useState<Module[]>(() => USES.map(u => u.key).filter(k => !modules.disabled.includes(k)))
  const [tour, setTour] = useState(true)

  const go = (n: number) => setOnboarding({ setup: Math.max(0, Math.min(n, SETUP_STEPS - 1)) })

  const next = () => {
    if (step === 1) modules.set(disabledFrom(uses))
    go(step + 1)
  }
  const skip = () => go(step + 1)
  const finish = () => setOnboarding({ setup: null, tour })

  const others = profiles.filter(p => p.id !== profile.id)
  const salvarPerfil = async (v: { name: string; color: string; avatar: string | null }) => {
    await save({ version: 1, profiles: profiles.map(p => (p.id === profile.id ? { ...p, ...v } : p)) })
    go(1)
  }

  return (
    <div className="wz">
      <aside className="wz-l">
        <div className="logo">yield<b>.</b></div>
        <ol className="wz-steps">
          {STEPS.map((s, i) => (
            <li key={s.t} className={i < step ? 'done' : i === step ? 'cur' : undefined} aria-current={i === step ? 'step' : undefined}>
              <span className="wz-n">{i < step ? <Check size={12} aria-hidden /> : i + 1}</span>
              <span>{s.t}<small>{s.d}</small></span>
            </li>
          ))}
        </ol>
        <div className="muted wz-hint">Tudo aqui dá para mudar depois em Configurações.</div>
      </aside>
      <main className="wz-r">
        <div className="muted wz-count">Passo {step + 1} de {SETUP_STEPS}</div>
        {step === 0 && <>
          <h1>Vamos começar</h1>
          <p className="lead">Como a gente te chama? O PIN é opcional: serve para quando mais alguém usa este computador.</p>
          <ProfileForm id="wz-perfil" initial={profile} others={others} submitLabel="Continuar" actions={false} onSubmit={salvarPerfil} />
          <PinConfig />
        </>}
        {step === 1 && <>
          <h1>O que você quer acompanhar?</h1>
          <p className="lead">Escolha um ou mais. Cada escolha liga as abas do menu correspondentes.</p>
          <div className="wz-choice" role="group" aria-label="Como você quer usar">
            {USES.map(u => {
              const on = uses.includes(u.key)
              return (
                <button key={u.key} type="button" className={`wz-ch${on ? ' sel' : ''}`} aria-pressed={on}
                  onClick={() => setUses(on ? uses.filter(k => k !== u.key) : [...uses, u.key])}>
                  <span className="tick" aria-hidden>{on && <Check size={12} />}</span>
                  <u.icon size={20} aria-hidden />
                  <b>{u.title}</b>
                  <span className="t2">{u.text}</span>
                  <span className="muted">{tabsOf(u.key).join(' · ')}</span>
                </button>
              )
            })}
          </div>
          {uses.length === 0 && <div className="note" style={{ marginTop: 12 }}>Escolha pelo menos um.</div>}
        </>}
        {step === 2 && <>
          <h1>Conectar suas contas</h1>
          <p className="lead">Só leitura: o yield nunca movimenta dinheiro. Dá para pular e conectar ou importar depois em Configurações.</p>
          <div className="wz-cards">
            <OpenFinance />
            {!modules.disabled.includes('investimentos') && <><Binance /><div style={{ marginTop: 12 }}><ImportarB3 /></div></>}
            {!modules.disabled.includes('orcamento') && <div style={{ marginTop: 12 }}><ImportarOrcamento /></div>}
          </div>
        </>}
        {step === 3 && <>
          <h1>Tudo pronto, {profile.name}</h1>
          <p className="lead">Seu yield ficou assim. Dá para mudar qualquer coisa em Configurações.</p>
          <div className="conn-list wz-sum">
            <div className="conn-row"><div className="grow"><b>Perfil</b><div className="muted">{profile.name} · {hasPin ? 'com PIN' : 'sem PIN'}</div></div></div>
            <div className="conn-row"><div className="grow"><b>Abas</b><div className="muted">{USES.filter(u => !modules.disabled.includes(u.key)).map(u => u.title).join(', ')}</div></div></div>
            <div className="conn-row"><div className="grow"><b>Contas</b><div className="muted">{[
              gastos.data.pluggyItems.length ? `${gastos.data.pluggyItems.length} ${gastos.data.pluggyItems.length === 1 ? 'banco' : 'bancos'} pelo Open Finance` : null,
              data.cryptoBalances.length ? 'Binance conectada' : null,
            ].filter(Boolean).join(' · ') || 'Nenhuma ainda'}</div></div></div>
          </div>
          <label className="toggle-row" style={{ marginTop: 16, maxWidth: 560 }}>
            <span>Mostrar um tour rápido pelo app<small>4 ou 5 balões apontando onde fica cada coisa</small></span>
            <input type="checkbox" className="switch" role="switch" checked={tour} onChange={e => setTour(e.target.checked)} />
          </label>
        </>}
        <div className="wz-foot">
          {step > 0 && <button type="button" className="b" onClick={() => go(step - 1)}>Voltar</button>}
          <span className="sp" />
          {step > 0 && step < SETUP_STEPS - 1 && <button type="button" className="b ghost" onClick={skip}>Pular</button>}
          {step === 0 ? <button type="submit" form="wz-perfil" className="b pri">Continuar</button>
            : step < SETUP_STEPS - 1 ? <button type="button" className="b pri" disabled={(step === 1 && !uses.length)} onClick={next}>Continuar</button>
              : <button type="button" className="b pri" onClick={finish}>Abrir o yield</button>}
        </div>
      </main>
    </div>
  )
}
