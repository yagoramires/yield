import { getVersion } from '@tauri-apps/api/app'
import { listen } from '@tauri-apps/api/event'
import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { useEffect, useRef, useState } from 'react'
import { errText } from '../domain/text'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** Só o app de mesa se atualiza; na web o updater e o listener do menu nem existem. */
export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** Procura versão nova nas Releases do GitHub (assinada; a chave pública está no tauri.conf.json). */
export function useUpdate(auto: boolean) {
  const [version, setVersion] = useState<string | null>(null)
  const [update, setUpdate] = useState<Update | null>(null)
  const [state, setState] = useState<{ checking?: boolean; progress?: number; error?: string; upToDate?: boolean }>({})

  const procurar = async (manual: boolean) => {
    setState({ checking: true })
    try {
      const u = await check()
      setUpdate(u)
      setState({ upToDate: !u })
    } catch (e) {
      setState(manual ? { error: `Não foi possível procurar atualização: ${errText(e)}` } : {}) // sem internet ao abrir: fica quieto
    }
  }

  const instalar = async () => {
    if (!update) return
    let total = 0, got = 0
    setState({ progress: 0 })
    try {
      await update.downloadAndInstall(ev => {
        if (ev.event === 'Started') total = ev.data.contentLength ?? 0
        else if (ev.event === 'Progress') { got += ev.data.chunkLength; setState({ progress: total ? Math.round((got / total) * 100) : 0 }) }
      })
      await relaunch()
    } catch (e) { setState({ error: `Não foi possível atualizar: ${errText(e)}` }) }
  }

  useEffect(() => {
    void getVersion().then(setVersion, () => {})
    if (auto) void procurar(false)
  }, [auto])

  return { version, update, state, procurar, instalar }
}

/** Faixa no topo quando há versão nova; some com "Depois" até o próximo início. Também responde ao menu "Procurar atualizações…". */
export function UpdateBanner() {
  return isDesktop ? <Banner /> : null
}

function Banner() {
  const { update, state, procurar, instalar } = useUpdate(true)
  const [later, setLater] = useState(false)
  const [asked, setAsked] = useState(false)
  const procurarRef = useRef(procurar)
  procurarRef.current = procurar
  useEffect(() => {
    const off = listen('menu-check-updates', () => { setLater(false); setAsked(true); void procurarRef.current(true) }).catch(() => null)
    return () => { void off.then(f => f?.()) }
  }, [])
  useEffect(() => {
    if (!asked || !state.upToDate) return
    const t = setTimeout(() => setAsked(false), 4000)
    return () => clearTimeout(t)
  }, [asked, state.upToDate])
  if ((!update || later) && asked && (state.checking || state.upToDate || state.error)) return (
    <div className={BANNER} role="status">
      <span>{state.checking ? 'Procurando atualização…' : state.error ?? 'Você está na versão mais recente.'}</span>
      <Button size="sm" variant="ghost" onClick={() => setAsked(false)}>Fechar</Button>
    </div>
  )
  if (!update || later) return null
  const installing = state.progress !== undefined
  return (
    <div className={BANNER} role="status">
      <span><b className="font-semibold text-foreground">yield {update.version} disponível.</b> {installing ? `Baixando… ${state.progress}%` : 'Atualiza e reinicia em segundos; seus dados ficam.'}</span>
      {state.error && <span className="text-sav">{state.error}</span>}
      <span className="flex flex-wrap items-center gap-1.5">
        {!installing && <Button size="sm" variant="ghost" onClick={() => setLater(true)}>Depois</Button>}
        <Button size="sm" disabled={installing} onClick={() => void instalar()}>{installing ? 'Atualizando…' : 'Atualizar e reiniciar'}</Button>
      </span>
    </div>
  )
}

export const BANNER = 'mb-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground'

/** Cartão de Configurações: versão atual e busca manual. */
export function AtualizacaoCard() {
  return isDesktop ? <UpdateCard /> : null
}

function UpdateCard() {
  const { version, update, state, procurar, instalar } = useUpdate(false)
  const installing = state.progress !== undefined
  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Atualizações</h2>
        <p className="mt-1 text-xs text-muted-foreground">Versão {version ?? '…'}. O yield procura versão nova ao abrir e avisa no topo.</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {update
          ? <Button size="sm" disabled={installing} onClick={() => void instalar()}>{installing ? `Baixando… ${state.progress}%` : `Atualizar para ${update.version}`}</Button>
          : <Button size="sm" variant="outline" disabled={state.checking} onClick={() => void procurar(true)}>{state.checking ? 'Procurando…' : 'Procurar atualização'}</Button>}
      </div>
      {state.upToDate && <p className="text-xs text-muted-foreground">Você está na versão mais recente.</p>}
      {state.error && <p className="rounded-lg border border-sav/40 bg-sav/10 px-2.5 py-2 text-xs text-sav">{state.error}</p>}
    </Card>
  )
}
