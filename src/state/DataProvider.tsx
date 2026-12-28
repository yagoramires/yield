import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createApi, type Api } from '../cloud/remote'
import { invokeData } from '../cloud/supabase'
import { pluggySync, proxyFetch } from '../cloud/functions'
import { fetchBinanceBalances } from '../cripto/binance'
import { getBinanceSend } from '../cripto/secrets'
import { syncCryptoCosts } from '../cripto/aportado'
import { binanceErrorText, costSummaryText } from '../cripto/mensagens'
import type { Dataset } from '../db/repo'
import type { Category, ManualAsset, Possession, Txn } from '../domain/records'
import { computeDarfs, type DarfResult } from '../domain/darf'
import { replay, type ReplayResult } from '../domain/ledger'
import { buildPortfolio, type Portfolio } from '../domain/portfolio'
import { rfHoldings } from '../domain/rendaFixa'
import { computeTax, type TaxMonth } from '../domain/tax'
import { REFRESH_MS } from '../quotes/yahoo'
import { yahooSymbol } from '../domain/ledger'
import { monthOf } from '../domain/money'
import type { GastosData } from '../db/gastosRepo'
import { categorize, normalizeDescription } from '../domain/gastos'
import { pairTransfers, type TransferLink } from '../domain/transferencias'
import { planKindOf } from '../domain/categoriaPlano'
import { detectSubscriptions, type Subscription } from '../domain/assinaturas'
import type { Month } from '../domain/types'
import type { SyncResult } from '../openfinance/sync'
import { NO_FILTER, type TxnFilter } from '../domain/gastos'
import type { OrcamentoData, PlanoData } from '../db/orcamentoRepo'
import { prepaidTxnIds, purchases, type Purchase } from '../domain/parcelas'
import { autoPlan } from './autoPlan'
import { bankAssets, reservaInvestments } from '../domain/bancoInvest'
import { defaultMonth } from '../domain/orcamento'
import { errText } from '../domain/text'
import { useActingOwner, ViewingAs } from '../cloud/actingOwner'

export interface Gastos {
  data: GastosData
  categorize(t: Txn): Category | null
  prepaid: Set<string> // parcelas antecipadas (mesma compra, mesma data): já pagas, não contam como gasto
  transfers: Map<string, TransferLink> // id do lançamento → o outro lado do par entre contas suas
  subscriptions: Subscription[]
  alias(description: string): string | undefined // nome que a pessoa deu a essa cobrança; a descrição do extrato não muda
  purchases: Purchase[] // compras parceladas no cartão, calculadas uma vez por mudança nos lançamentos
  syncing: boolean
  lastSyncResult: SyncResult | null
  syncNow(refresh?: boolean): Promise<void>
  month: Month
  setMonth(m: Month): void
  filter: TxnFilter
  setFilter(f: TxnFilter): void
}

export interface Orcamento {
  data: OrcamentoData
  plano: PlanoData // ajustes da pessoa: ficam aqui para a tela já abrir com eles, sem piscar o plano automático
  reloadPlano(): Promise<void>
  autoRemoved: string[] // parcelas que o plano automático tirou nesta sessão (quitadas ou repetidas)
  month: Month
  setMonth(m: Month): void
  reload(): Promise<void>
}

export interface AppData {
  data: Dataset
  derived: { replay: ReplayResult; tax: TaxMonth[]; darfs: DarfResult; portfolio: Portfolio; bank: ManualAsset[] /* investimentos do banco na Carteira, só leitura */ }
  api: Api // os repos rodam no servidor: `api.gastosRepo.loadGastos()`
  owner: string // de quem são os dados (os segredos da Pluggy e da Binance são dele)
  reload(): Promise<void>
  refreshing: boolean
  refreshQuotesNow(): Promise<void>
  lastRefresh: { at: string; ok: string[]; failed: string[] } | null
  gastos: Gastos
  orcamento: Orcamento
  bens: { list: Possession[]; reload(): Promise<void> }
  binance: { syncing: boolean; error: string | null; noKey: boolean /* não conectada: não é erro */; earnSkipped: boolean; syncNow(): Promise<void>; reset(): void
    cost: { loading: boolean; note: string | null; progress: string | null }; fetchCost(): Promise<void> /* aportado pelo histórico: só quando o dono pede */ }
}

const Ctx = createContext<AppData | null>(null)

export function useData(): AppData {
  const v = useContext(Ctx)
  if (!v) throw new Error('useData fora do DataProvider')
  return v
}

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Categoria de cada lançamento como as telas mostram (pares entre contas, parcelas antecipadas, regras); a tela Pessoas usa o mesmo. */
export function categorizer(g: GastosData) {
  const accounts = new Map(g.accounts.map(a => [a.id, a]))
  const transfers = pairTransfers(g.txns, g.accounts, g.overrides)
  const ps = purchases(g.txns, todayISO(), g.paidOff)
  const prepaid = prepaidTxnIds(ps, todayISO())
  // dinheiro que só trocou de conta dentro do app não é aporte, nem quando a saída foi marcada como investimento
  const moved = pairTransfers(g.txns, g.accounts, {})
  const cats = new Map(g.categories.map(c => [c.id, c]))
  const transferencia = cats.get('transferencia') ?? null
  const of = (t: Txn) => {
    const a = accounts.get(t.accountId)
    const c = a ? categorize(t, a, g.rules, g.overrides, g.categories, { paired: transfers.has(t.id), prepaid: prepaid.has(t.id), ownerNames: g.ownerNames, companyNames: g.companyNames }) : null
    return c && transferencia && moved.has(t.id) && planKindOf(c, cats) === 'guardado' ? transferencia : c
  }
  const byId = new Map(g.txns.map(t => [t.id, of(t)]))
  const cat = (t: Txn) => (byId.has(t.id) ? byId.get(t.id)! : of(t))
  return { categorize: cat, transfers, prepaid, purchases: ps }
}

/** Os dados de quem está na tela (`useActingOwner`): trocar de dono remonta tudo, sem mostrar os dados do anterior enquanto carrega. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { owner } = useActingOwner()
  return <OwnerData key={owner} owner={owner}>{children}</OwnerData>
}

function OwnerData({ owner, children }: { owner: string; children: ReactNode }) {
  const api = useMemo(() => createApi(invokeData, owner), [owner])
  const sys = useMemo(() => createApi(invokeData, owner, { system: true }), [owner]) // manutenção automática: sem "editado por"
  const [data, setData] = useState<Dataset | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState<AppData['lastRefresh']>(null)
  const [gastosData, setGastosData] = useState<GastosData | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null)
  const [binance, setBinance] = useState<{ syncing: boolean; error: string | null; noKey: boolean; earnSkipped: boolean }>({ syncing: false, error: null, noKey: false, earnSkipped: false })
  const [costState, setCostState] = useState<{ loading: boolean; note: string | null; progress: string | null }>({ loading: false, note: null, progress: null })
  const [month, setMonth] = useState<Month>(monthOf(todayISO()))
  const [filter, setFilter] = useState<TxnFilter>(NO_FILTER)
  const [orcData, setOrcData] = useState<OrcamentoData | null>(null)
  const [plano, setPlano] = useState<PlanoData | null>(null)
  const [orcMonth, setOrcMonth] = useState<Month | null>(null) // null: defaultMonth até o usuário navegar
  const [bens, setBens] = useState<Possession[] | null>(null)
  const [autoRemoved, setAutoRemoved] = useState<string[]>([])
  const autoRuns = useRef({ running: false, again: false, streak: 0 })

  const reload = useCallback(async () => {
    const [ds, g, o, b] = await Promise.all([api.repo.loadAll(), api.gastosRepo.loadGastos(), api.orcamentoRepo.loadOrcamento(), api.bensRepo.loadBens()])
    setData(ds); setGastosData(g); setOrcData(o); setBens(b)
  }, [api])

  const reloadOrcamento = useCallback(async () => { setOrcData(await api.orcamentoRepo.loadOrcamento()) }, [api])

  const reloadPlano = useCallback(async () => { setPlano(await api.orcamentoRepo.loadPlano()) }, [api])

  const reloadBens = useCallback(async () => { setBens(await api.bensRepo.loadBens()) }, [api])

  // Roda no servidor (o cron diário também); erros (inclusive credencial ausente) vão para lastSyncResult.errors e aparecem na linha de avisos.
  const syncingRef = useRef(false)
  const syncNow = useCallback(async (refresh = false) => {
    if (syncingRef.current) return
    syncingRef.current = true; setSyncing(true)
    const fail = (message: string): SyncResult => ({ accounts: 0, inserted: 0, removed: 0, errors: [{ itemId: '', label: 'Open Finance', message }], investments: [] })
    try {
      const r = await pluggySync(owner, refresh)
      // cada banco vira um item ou um erro: sem nenhum dos dois, não há banco cadastrado
      setLastSyncResult(r.items?.length || r.errors.length ? r : fail('Nenhum banco cadastrado em Configurações › Contas conectadas.'))
      const [ds, g] = await Promise.all([api.repo.loadAll(), api.gastosRepo.loadGastos()]) // compras e vendas da Pluggy mudam a carteira
      setData(ds); setGastosData(g)
    } catch (e) { setLastSyncResult(fail(`Não foi possível sincronizar: ${errText(e)}`)) }
    syncingRef.current = false; setSyncing(false)
  }, [api, owner])

  // a carteira que está na tela: a cotação monta a lista de símbolos dela, sem pedir tudo ao servidor de novo
  const dataRef = useRef<Dataset | null>(null)
  useEffect(() => { dataRef.current = data }, [data])
  const setDataset = useCallback((ds: Dataset) => { dataRef.current = ds; setData(ds) }, [])

  // Saldos da Binance: só leitura; erro fica no aviso do card Cripto e os últimos saldos continuam guardados.
  // A Binance é lida aqui, chamada a chamada pela função `binance` (o histórico leva minutos, mais que uma Edge Function aguenta); gravar vai pelo api.
  const binanceFailed = useRef(false) // falhou (sem chave, erro): o ciclo automático para até a pessoa sincronizar à mão
  const syncBinance = useCallback(async () => {
    setBinance(b => ({ ...b, syncing: true }))
    try {
      const send = await getBinanceSend(owner)
      if (!send) { binanceFailed.current = true; return setBinance({ syncing: false, error: null, noKey: true, earnSkipped: false }) }
      const r = await fetchBinanceBalances(send)
      await api.rendaFixaRepo.saveCryptoBalances(r.balances, new Date().toISOString())
      setDataset(await api.repo.loadAll())
      binanceFailed.current = false
      setBinance({ syncing: false, error: null, noKey: false, earnSkipped: r.earnSkipped })
    } catch (e) { binanceFailed.current = true; setBinance({ syncing: false, error: binanceErrorText(e), noKey: false, earnSkipped: false }) }
  }, [api, owner, setDataset])

  // Histórico inteiro da Binance (centenas de chamadas): fonte que falha vira aviso e o resto é gravado.
  const fetchCryptoCost = useCallback(async () => {
    setCostState({ loading: true, note: null, progress: null })
    try {
      const send = await getBinanceSend(owner)
      if (!send) return setCostState({ loading: false, note: 'Sem chave da Binance: configure em Configurações › Contas conectadas.', progress: null })
      const r = await syncCryptoCosts(api.rendaFixaRepo, send, proxyFetch, undefined, undefined, progress => setCostState(s => ({ ...s, progress })))
      setDataset(await api.repo.loadAll())
      setCostState({ loading: false, note: costSummaryText(r), progress: null })
    } catch (e) { setCostState({ loading: false, note: binanceErrorText(e), progress: null }) }
  }, [api, owner, setDataset])

  // Falha de cotação nunca derruba a tela: só deixa as cotações antigas.
  const refreshQuotesNow = useCallback(async () => {
    const ds = dataRef.current
    if (!ds) return
    setRefreshing(true)
    try {
      const { positions } = replay(ds.trades, ds.events)
      const symbols = new Set([...positions.filter(p => p.qty > 0).map(p => yahooSymbol(p.ticker)), ...ds.manualAssets.flatMap(a => (a.quoteSymbol ? [a.quoteSymbol] : [])),
        // exterior é cotado em US$ e convertido pelo dólar do dia; cripto da Binance pela cotação em real
        ...(ds.manualAssets.some(a => a.currency === 'USD') || ds.cryptoBalances.some(c => c.qty > 0) ? ['BRL=X'] : []), ...ds.cryptoBalances.flatMap(c => (c.qty > 0 && c.asset !== 'BRL' ? [`${c.asset}-USD`] : []))])
      setLastRefresh({ at: new Date().toISOString(), ...(await sys.ops.refreshQuotes([...symbols])) })
      setDataset(await api.repo.loadAll()) // o refresh grava cotações, proventos por cota e segmentos: recarrega o que mudou
    } catch { /* offline ou Yahoo fora do ar */ }
    setRefreshing(false)
  }, [api, sys, setDataset])

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined
    let cancelled = false
    ;(async () => {
      try {
        await Promise.all([sys.repo.renormalizeBrokers(), sys.yahoo.repairCryptoSymbols()]) // reparos de uma vez só, antes de ler
        const [ds, g, o, b, p] = await Promise.all([api.repo.loadAll(), api.gastosRepo.loadGastos(), api.orcamentoRepo.loadOrcamento(), api.bensRepo.loadBens(), api.orcamentoRepo.loadPlano()])
        if (cancelled) return
        dataRef.current = ds // o efeito que sincroniza o ref só roda depois deste render
        setData(ds); setGastosData(g); setOrcData(o); setBens(b); setPlano(p)
        // a Binance só é lida na abertura de quem já salvou saldos (mesmo zerados: é assim que se sabe se ainda há chave); com o app aberto, cotações (e a Binance, de quem usa) a cada 15 min
        const tick = () => void (!binanceFailed.current && dataRef.current?.cryptoBalances.length ? syncBinance().then(refreshQuotesNow) : refreshQuotesNow())
        tick()
        timer = setInterval(tick, REFRESH_MS)
      } catch (e) {
        if (!cancelled) setError(`Não foi possível abrir os dados: ${errText(e)}`)
      }
    })()
    return () => { cancelled = true; if (timer) clearInterval(timer) }
  }, [api, sys, refreshQuotesNow, syncBinance])

  // replay, imposto e DARF só dependem da carteira: editar o orçamento não refaz essas contas
  const core = useMemo(() => {
    if (!data) return null
    const rp = replay(data.trades, data.events)
    const today = todayISO()
    const firstSale = rp.sales.reduce((m, s) => (monthOf(s.tradeDate) < m ? monthOf(s.tradeDate) : m), '2020-01')
    const from = data.openingLoss && data.openingLoss.month < firstSale ? data.openingLoss.month : firstSale
    const tax = computeTax(rp.sales, rp.warnings, from, monthOf(today), data.openingLoss)
    return { replay: rp, tax, darfs: computeDarfs(tax, data.payments, today), today }
  }, [data])
  const derived = useMemo(() => {
    if (!data || !core) return null
    // investimentos do banco (Pluggy) entram como itens só de leitura: só de bancos ainda conectados e fora os ligados a uma reserva;
    // com títulos abertos da B3, o que a Posição já mostra (CDB, LCI, Tesouro…) não entra de novo
    const live = data.bankInvestments.filter(b => gastosData?.pluggyItems.some(i => i.itemId === b.itemId) ?? true)
    const reserved = new Set([...reservaInvestments(orcData?.reservas ?? [], live, orcData?.reservaLinks ?? {}).values()].flat().map(b => b.id))
    const rf = rfHoldings(data.rfMoves, data.rfPositions)
    const bank = bankAssets(live, reserved, rf.some(h => !h.closed))
    return { replay: core.replay, tax: core.tax, darfs: core.darfs, bank,
      portfolio: buildPortfolio(core.replay.positions, data.quotes, [...data.manualAssets, ...bank], data.dividends, core.today, { rf, crypto: data.cryptoBalances }) }
  }, [data, core, gastosData?.pluggyItems, orcData?.reservas, orcData?.reservaLinks])

  // Separado do derived de investimentos: trocar mês ou filtro não refaz o replay.
  const gastosDerived = useMemo(() => {
    if (!gastosData) return null
    const g = categorizer(gastosData)
    return { ...g, alias: (d: string) => gastosData.aliases?.[normalizeDescription(d)], subscriptions: detectSubscriptions(gastosData.txns, g.categorize, gastosData.dismissed, todayISO(), gastosData.canceledSubs, gastosData.subPrices, gastosData.manualSubs) }
  }, [gastosData])

  // o plano se mantém sozinho a cada mudança nos dados; `streak` corta um laço se uma rodada sempre achar o que mudar
  useEffect(() => {
    const run = autoRuns.current
    if (!orcData || !gastosData || !gastosDerived || !bens || run.streak >= 3) return
    if (run.running) { run.again = true; return } // dados mudaram no meio da rodada: roda de novo no fim
    run.running = true
    autoPlan(sys.orcamentoRepo, orcData, gastosData, gastosDerived.categorize, gastosDerived.subscriptions, bens, todayISO(), gastosDerived.purchases)
      .then(async r => {
        if (r.removed.length) setAutoRemoved(x => [...new Set([...x, ...r.removed])])
        run.streak = r.changed ? run.streak + 1 : 0
        if (r.changed) await reloadOrcamento()
      })
      .catch(() => { run.streak = 3 }) // falhou: o plano à mão continua funcionando, sem tentar de novo nesta sessão
      .finally(() => { run.running = false; if (run.again) { run.again = false; void reloadOrcamento() } })
  }, [sys, orcData, gastosData, gastosDerived, bens, reloadOrcamento])

  const value = useMemo<AppData | null>(() => {
    if (!data || !derived || !gastosData || !gastosDerived || !orcData || !bens || !plano) return null
    return {
      data, api, owner, reload, refreshing, refreshQuotesNow, lastRefresh, derived,
      gastos: { data: gastosData, ...gastosDerived, syncing, lastSyncResult, syncNow, month, setMonth, filter, setFilter },
      orcamento: { data: orcData, plano, reloadPlano, autoRemoved, month: orcMonth ?? defaultMonth(orcData.months, todayISO()), setMonth: setOrcMonth, reload: reloadOrcamento },
      bens: { list: bens, reload: reloadBens },
      binance: { ...binance, syncNow: syncBinance, reset: () => { setBinance({ syncing: false, error: null, noKey: true, earnSkipped: false }); setCostState({ loading: false, note: null, progress: null }) }, cost: costState, fetchCost: fetchCryptoCost },
    }
  }, [api, owner, data, derived, gastosData, gastosDerived, reload, refreshing, refreshQuotesNow, lastRefresh, syncing, lastSyncResult, syncNow, month, filter, orcData, plano, reloadPlano, autoRemoved, orcMonth, reloadOrcamento, bens, reloadBens, binance, syncBinance, costState, fetchCryptoCost])

  if (error || !value) return (
    <main className={LOADING}>
      <ViewingAs />
      {error
        ? <><h1 className="text-xl font-bold text-foreground">yield</h1><div className="mt-2.5 rounded-lg border border-sav/40 bg-sav/10 px-2.5 py-2 text-xs text-sav">{error}</div></>
        : <div className="text-xs text-muted-foreground">Abrindo dados…</div>}
    </main>
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

const LOADING = 'min-h-0 min-w-0 flex-1 overflow-auto px-3.5 py-4.5 sm:p-5'
