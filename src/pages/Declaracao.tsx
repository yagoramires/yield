import { ChevronLeft, ChevronRight, CircleAlert, Copy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Broker, Issuer, PossessionKind } from '../domain/records'
import { BEM_CODES, bensDoAno, camposDoBem, camposDoItem, camposDoRendimento, discriminacao, discriminacaoRf, emissorDoBem, LOCALIZACAO, lucroIsentoDoAno, pendencias, RF_CODES, rendaFixaDoAno, rendaVariavelDoAno, rendimentosDoAno, rendimentosRfDoAno, type Bem, type LinhaRendimento, type Rendimento, type StatusBem, type TipoRf } from '../domain/declaracao'
import { comConhecidos } from '../domain/cnpjConhecidos'
import { rfInstitution } from '../domain/rendaFixa'
import { irDiscriminacao, irSituacao, KIND } from '../domain/bens'
import { normalizeBroker } from '../domain/ledger'
import { editCents, formatBRL, formatCents } from '../domain/money'
import type { AssetType } from '../domain/types'
import { todayISO, useData } from '../state/DataProvider'
import { useViewMode } from '../ui/mode'
import { DeclaracaoSimples } from './declaracao/Simples'
import { Cadastro } from './declaracao/Cadastro'
import { CopiarPrograma, CopyButton, type Passo } from './declaracao/Copy'
import { RendaVariavel, Rendimentos } from './declaracao/Rendimentos'
import { classColor } from './resumoInvestimentos/build'
import { ico } from '../ui/palette'
import { errText } from '../domain/text'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'

type Tab = 'bens' | 'rendimentos' | 'rv' | 'cadastro'
const CLASSES: AssetType[] = ['Ação', 'FII', 'ETF', 'BDR', 'ETF RF']

const INFO = 'rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground'
const ROW = 'flex w-full items-center gap-3 border-t px-4 py-2.5 text-left first:border-t-0'
const Val = ({ cents, prev }: { cents: number; prev: number }) => (
  <span className="flex shrink-0 flex-col items-end font-mono text-sm tabular-nums text-foreground">{formatCents(cents)}<small className="text-2xs text-muted-foreground">era {formatCents(prev)}</small></span>
)
const Group = ({ title, cents, children }: { title: string; cents: number; children: ReactNode }) => (
  <Card className="gap-0 overflow-hidden p-0">
    <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground"><span className="min-w-0 truncate">{title}</span><span className="shrink-0 font-mono whitespace-nowrap tabular-nums">R$ {formatCents(cents)}</span></div>
    {children}
  </Card>
)

const Avatar = ({ b, size = 32 }: { b: Bem; size?: number }) => (
  <span className="inline-grid shrink-0 place-items-center rounded-full text-2xs font-bold tracking-tight text-(--ico) bg-[color-mix(in_srgb,var(--ico)_13%,transparent)] light:text-[color-mix(in_oklab,var(--ico)_58%,#000)] light:bg-[color-mix(in_srgb,var(--ico)_18%,transparent)]" style={{ width: size, height: size, ...ico(classColor(b.assetType)) }} aria-hidden>{b.ticker.slice(0, 4)}</span>
)

const Linha = ({ codigo, titulo, detalhe, cents }: { codigo: string; titulo: string; detalhe: string; cents: number }) => (
  <div className="flex min-w-0 items-center gap-3 border-t py-2 first:border-t-0">
    <Badge variant="outline" className="w-9 shrink-0 font-mono tabular-nums">{codigo}</Badge>
    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm text-foreground">{titulo}</span><span className="truncate text-xs text-muted-foreground">{detalhe}</span></span>
    <Money cents={cents} className="shrink-0 text-sm text-foreground" />
  </div>
)
const pagadoras = (rs: Rendimento[]) => (rs.length === 0 ? 'nada no ano' : rs.length === 1 ? rs[0].name ?? rs[0].tickers.join(', ') : `${rs.length} pagadoras`)
const STATUS_BEM: Record<StatusBem, string> = { ok: 'border-pos/40 text-pos', conferir: 'border-s-duvida/40 text-s-duvida' }

/**
 * Pré-declaração. `embedded`: dentro de "Imposto de Renda", que já tem o título da tela.
 * `onProgresso` recebe o % pronto (a aba mostra). "Copiar pro programa" troca a tela pelo passo a passo, com "Voltar".
 */
type Props = { embedded?: boolean; onProgresso?: (pct: number) => void }

export function Declaracao(props: Props) {
  return useViewMode() === 'simples' ? <DeclaracaoSimples {...props} /> : <DeclaracaoCompleta {...props} />
}

function DeclaracaoCompleta({ embedded = false, onProgresso }: Props) {
  const { api, data, derived, bens: meusBens } = useData()
  const thisYear = Number(todayISO().slice(0, 4))
  const firstYear = Math.min(thisYear - 1, ...data.trades.map(t => Number(t.settleDate.slice(0, 4))), ...data.rfMoves.map(m => Number(m.date.slice(0, 4))))
  const [year, setYear] = useState(thisYear - 1)
  const [tab, setTab] = useState<Tab>('bens')
  const [picked, setPicked] = useState<string | null>(null)
  const [cad, setCad] = useState<{ issuers: Issuer[]; brokers: Broker[] }>({ issuers: [], brokers: [] })
  const [error, setError] = useState<string | null>(null)
  const [copiando, setCopiando] = useState(false)

  const reloadCad = useCallback(async () => { setCad(await api.irRepo.loadCadastro()) }, [api])
  useEffect(() => { reloadCad().catch(e => setError(`Não foi possível ler o cadastro: ${errText(e)}`)) }, [reloadCad])

  const cadastro = new Map(cad.issuers.map(i => [i.ticker, i]))
  // CNPJ que a pessoa não cadastrou vem da lista conhecida
  const issuers = comConhecidos(cadastro)
  const brokers = new Map(cad.brokers.map(b => [b.code, b]))
  // dois replays por ano: só refaz quando os dados ou o ano mudam, não a cada clique
  const bens = useMemo(() => bensDoAno(data.trades, data.events, year), [data.trades, data.events, year])
  // o CNPJ também é achado pelo ticker antigo de uma mudança de ticker
  const emissor = (b: Bem) => emissorDoBem(b.ticker, cadastro, b.oldTickers)
  // CNPJ "conferir" só aparece na linha do bem; não entra na discriminação, nos rendimentos nem tira da pendência
  const issuerOf = (b: Bem) => { const e = emissor(b); return e.status === 'ok' ? e.issuer : undefined }
  const types = useMemo(() => new Map(data.trades.map(t => [t.ticker, t.assetType])), [data.trades])
  // provento pago com o ticker antigo de uma mudança de ticker acha a empresa pelo ticker novo
  const issuersRend = new Map([...issuers, ...bens.flatMap(b => { const i = issuerOf(b); return i ? b.oldTickers.map(o => [o, i] as const) : [] })])
  const rendimentos = rendimentosDoAno(data.dividends, year, issuersRend, t => types.get(t))
  const rf = useMemo(() => rendaFixaDoAno(data.rfMoves, data.rfPositions, year), [data.rfMoves, data.rfPositions, year])
  const rendimentosRf = rendimentosRfDoAno(data.rfMoves, data.rfPositions, year)
  const isento20 = lucroIsentoDoAno(derived.tax, year)
  const rv = rendaVariavelDoAno(derived.tax, data.payments, year)
  // o CNPJ também é achado pelo ticker antigo de uma mudança de ticker
  const issuersEff = new Map([...issuers, ...bens.flatMap(b => { const i = issuerOf(b); return i ? [[b.ticker, i] as const] : [] })])
  const pend = pendencias(bens, rendimentos, issuersEff, brokers)
  const pendCount = pend.tickers.length + pend.brokers.length

  // bens cadastrados em Meus bens: situação em 31/12 pelo custo (financiado, pelo que já foi pago)
  const fisicos = meusBens.list.flatMap(p => { const cur = irSituacao(p, year); return cur ? [{ p, cents: cur.cents, prevCents: irSituacao(p, year - 1)?.cents ?? 0 }] : [] })
  const total = bens.reduce((s, b) => s + b.costCents, 0) + rf.reduce((s, b) => s + b.appliedCents, 0) + fisicos.reduce((s, b) => s + b.cents, 0)
  const totalPrev = bens.reduce((s, b) => s + b.costPrevCents, 0) + rf.reduce((s, b) => s + b.appliedPrevCents, 0) + fisicos.reduce((s, b) => s + b.prevCents, 0)
  const isentos = [...rendimentos, ...rendimentosRf].filter(r => r.linha === '09' || r.linha === '99' || r.linha === '12').reduce((s, r) => s + r.cents, 0) + isento20
  const exclusiva = [...rendimentos, ...rendimentosRf].filter(r => r.linha === '10' || r.linha === '06')
  const darf = [...rv.comum, ...rv.fii].reduce((s, l) => s + l.darfPaidCents, 0)
  const sel = bens.find(b => b.ticker === picked) ?? bens[0]

  // progresso por ficha: cada item conta como pronto quando o yield já tem tudo para preencher
  const rendTodos = [...rendimentos, ...rendimentosRf]
  const porLinha = (l: LinhaRendimento) => rendTodos.filter(r => r.linha === l)
  const conta = (xs: boolean[]) => ({ pronto: xs.filter(Boolean).length, total: xs.length })
  const mesesRv = derived.tax.filter(m => m.month.startsWith(`${year}-`) && (m.stockSalesCents > 0 || m.comum.resultCents !== 0 || m.fii.resultCents !== 0))
  const mesesIsentos = derived.tax.filter(m => m.month.startsWith(`${year}-`) && m.comum.exemptProfitCents > 0).length
  const fichas: [string, { pronto: number; total: number }][] = [
    ['Bens e Direitos', conta([...bens.map(b => emissor(b).status === 'ok'), ...rf.map(b => !b.partial), ...fisicos.map(() => true)])],
    ['Rendimentos isentos', conta([...['09', '99'].flatMap(l => porLinha(l as LinhaRendimento).map(r => r.cnpj !== null)), ...porLinha('12').map(r => r.cnpj !== null), ...(isento20 > 0 ? [true] : [])])],
    ['Tributação exclusiva', conta([...porLinha('10').map(r => r.cnpj !== null), ...porLinha('06').map(r => r.cnpj !== null)])],
    ['Renda variável', conta(mesesRv.map(m => !m.incomplete))],
  ]
  const pronto = fichas.reduce((s, [, f]) => s + f.pronto, 0), totalItens = fichas.reduce((s, [, f]) => s + f.total, 0)
  const pct = totalItens ? Math.round((pronto / totalItens) * 100) : 100
  useEffect(() => { onProgresso?.(pct) }, [pct, onProgresso])
  const isentosLinhas = [
    { codigo: '09', titulo: 'Lucros e dividendos', detalhe: pagadoras(porLinha('09')), cents: porLinha('09').reduce((s, r) => s + r.cents, 0) },
    { codigo: '20', titulo: 'Ações até R$ 20 mil/mês', detalhe: mesesIsentos ? `${mesesIsentos} ${mesesIsentos === 1 ? 'mês' : 'meses'}` : 'nada no ano', cents: isento20 },
    { codigo: '99', titulo: 'Rendimentos de FII', detalhe: pagadoras(porLinha('99')), cents: porLinha('99').reduce((s, r) => s + r.cents, 0) },
    ...(porLinha('12').length ? [{ codigo: '12', titulo: 'LCI, LCA, CRI e CRA', detalhe: pagadoras(porLinha('12')), cents: porLinha('12').reduce((s, r) => s + r.cents, 0) }] : []),
  ]
  const exclusivosLinhas = [
    { codigo: '10', titulo: 'Juros sobre capital próprio', detalhe: pagadoras(porLinha('10')), cents: porLinha('10').reduce((s, r) => s + r.cents, 0) },
    { codigo: '06', titulo: 'Aplicações financeiras', detalhe: porLinha('06').length ? 'confira com o informe do banco' : 'nada no ano', cents: porLinha('06').reduce((s, r) => s + r.cents, 0) },
  ]
  const cadTickers = useMemo(() => [...new Set([...data.trades.map(t => t.ticker), ...data.dividends.map(d => d.ticker)])].sort().map(ticker => ({ ticker, cls: types.get(ticker) ?? '' })), [data.trades, data.dividends, types])

  const todas = [...bens.map(b => `${b.ticker} (${BEM_CODES[b.assetType].grupo}/${BEM_CODES[b.assetType].codigo})\n${discriminacao(b, year, issuerOf(b), brokers)}`),
    ...fisicos.map(({ p }) => `${p.name} (${KIND[p.kind].grupo}/${KIND[p.kind].codigo})\n${irDiscriminacao(p, year)}`)].join('\n\n')
  const tabs: [Tab, string][] = [['bens', 'Bens e Direitos'], ['rendimentos', 'Rendimentos'], ['rv', 'Renda variável'], ['cadastro', 'Cadastro']]

  const yearNav = (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="ghost" size="icon-sm" aria-label="Ano anterior" disabled={year <= firstYear} onClick={() => { setYear(year - 1); setPicked(null) }}><ChevronLeft aria-hidden /></Button>
      <b className="text-sm font-semibold text-foreground">Ano-calendário {year}</b>
      <Button variant="ghost" size="icon-sm" aria-label="Próximo ano" disabled={year >= thisYear} onClick={() => { setYear(year + 1); setPicked(null) }}><ChevronRight aria-hidden /></Button>
      <span className="text-xs text-muted-foreground">declaração entregue em {year + 1}</span>
    </div>
  )
  // passo a passo na ordem das fichas do programa: isentos, exclusiva, bens
  const rendPasso = (r: Rendimento, ficha: string): Passo => ({
    id: `r|${r.linha}|${r.payerKey}`, ficha, titulo: r.name ?? r.tickers.join(', '), sub: r.name ? r.tickers.join(', ') : '', codigo: r.linha,
    campos: camposDoRendimento(r, r.cnpj || r.tickers.length !== 1 ? undefined : sugestao(r.tickers[0])),
  })
  // CNPJ sugerido também pelo ticker antigo de uma mudança de ticker
  const sugestao = (t: string) => { const b = bens.find(x => x.ticker === t || x.oldTickers.includes(t)); return (b ? emissor(b) : emissorDoBem(t, cadastro)).issuer }
  const passos: Passo[] = copiando ? [
    ...rendTodos.filter(r => ['09', '99', '12'].includes(r.linha)).map(r => rendPasso(r, 'Rendimentos isentos')),
    ...(isento20 > 0 ? [{ id: 'r|20', ficha: 'Rendimentos isentos', titulo: 'Ações até R$ 20 mil/mês', sub: `${mesesIsentos} ${mesesIsentos === 1 ? 'mês' : 'meses'}`, codigo: '20',
      campos: [{ campo: 'Tipo de rendimento', valor: '20 – Ganhos líquidos em operações no mercado à vista de ações negociadas em bolsas de valores nas alienações realizadas até R$ 20.000,00 em cada mês', ondeColar: 'Rendimentos isentos › Novo › Tipo de rendimento' },
        { campo: 'Valor', valor: editCents(isento20), ondeColar: 'Rendimentos isentos › Novo › Valor' }] }] : []),
    ...rendTodos.filter(r => r.linha === '10' || r.linha === '06').map(r => rendPasso(r, 'Tributação exclusiva')),
    ...bens.map(b => ({ id: `b|${b.ticker}`, ficha: 'Bens e Direitos', titulo: b.ticker, sub: emissor(b).issuer?.name ?? 'CNPJ não cadastrado', codigo: `${BEM_CODES[b.assetType].grupo}·${BEM_CODES[b.assetType].codigo}`, campos: camposDoItem(b, year, emissor(b), brokers) })),
    ...rf.map(b => ({ id: `rf|${b.key}`, ficha: 'Bens e Direitos', titulo: b.name, sub: b.partial ? 'faltam compras antigas: confira o aplicado' : RF_CODES[b.tipo].classe, codigo: `${RF_CODES[b.tipo].grupo}·${RF_CODES[b.tipo].codigo}`,
      campos: camposDoBem(year, { ...RF_CODES[b.tipo], texto: discriminacaoRf(b, year, brokers), prevCents: b.appliedPrevCents, cents: b.appliedCents, conferir: b.partial }) })),
    ...fisicos.map(({ p, cents, prevCents }) => ({ id: `p|${p.id}`, ficha: 'Bens e Direitos', titulo: p.name, sub: KIND[p.kind].label, codigo: `${KIND[p.kind].grupo}·${KIND[p.kind].codigo}`,
      campos: camposDoBem(year, { ...KIND[p.kind], texto: irDiscriminacao(p, year), prevCents, cents }) })),
  ] : []

  const copyAll = (bens.length > 0 || fisicos.length > 0) && <CopyButton text={todas} label="Copiar todas as discriminações" what="todas as discriminações" />

  if (copiando) return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">{yearNav}<span className="text-xs text-muted-foreground">Pré-declaração › Copiar pro programa</span></div>
      <CopiarPrograma key={year} passos={passos} onVoltar={() => setCopiando(false)} />
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {embedded
        ? <div className="flex flex-wrap items-center justify-between gap-3">{yearNav}{copyAll}</div>
        : <PageHeader title="Declaração de IR" subtitle={yearNav} actions={copyAll} className="mb-0" />}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">Sua declaração de {year + 1} está {pct}% pronta</span>
            <span className="truncate text-xs text-muted-foreground">{pronto} de {totalItens} itens montados com o que o yield já sabe · bens {formatBRL(total)} em 31/12 (era {formatBRL(totalPrev)})</span>
          </div>
          <Button size="sm" onClick={() => setCopiando(true)}><Copy aria-hidden />Copiar pro programa</Button>
        </CardContent>
        <CardContent className="grid auto-rows-fr grid-cols-2 items-stretch gap-4 lg:grid-cols-4">
          {fichas.map(([nome, f]) => (
            <div key={nome} className="flex h-full min-w-0 flex-col justify-end gap-1.5">
              <div className="flex min-w-0 items-center justify-between gap-2 text-xs"><span className="truncate text-muted-foreground">{nome}</span><span className="shrink-0 font-mono tabular-nums text-foreground">{f.pronto}/{f.total}</span></div>
              <Progress value={f.total ? (f.pronto / f.total) * 100 : 100} aria-label={`${nome}: ${f.pronto} de ${f.total}`} className="h-1.5 bg-muted" />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:auto-rows-fr items-stretch gap-4 lg:grid-cols-2">
        <Card className="h-full min-w-0">
          <CardHeader className="flex items-center justify-between gap-2"><CardTitle className="truncate text-sm">Rendimentos isentos</CardTitle><Money cents={isentos} className="text-xs text-muted-foreground" /></CardHeader>
          <CardContent>{isentosLinhas.map(l => <Linha key={l.codigo} {...l} />)}</CardContent>
        </Card>
        <Card className="h-full min-w-0">
          <CardHeader className="flex items-center justify-between gap-2"><CardTitle className="truncate text-sm">Tributação exclusiva</CardTitle><Money cents={exclusiva.reduce((s, r) => s + r.cents, 0)} className="text-xs text-muted-foreground" /></CardHeader>
          <CardContent>
            {exclusivosLinhas.map(l => <Linha key={l.codigo} {...l} />)}
            <div className="flex min-w-0 items-center justify-between gap-3 border-t py-2 text-xs text-muted-foreground"><span className="truncate">DARF pago no ano (renda variável)</span><Money cents={darf} className="shrink-0 text-foreground" /></div>
          </CardContent>
        </Card>
      </div>

      <div className={INFO}>
        <b className="text-foreground">O que entra aqui:</b> ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 (Tesouro Direto, CDB, LCI/LCA, CRI/CRA, debêntures) e os imóveis e veículos de Meus bens.{' '}
        <b className="text-foreground">O que fica de fora:</b> conta corrente e poupança, renda fixa fora da B3 (CDB direto no banco, por exemplo), investimentos no exterior, cripto e previdência (PGBL/VGBL).
        Para esses, use o informe de rendimentos de cada instituição.
      </div>
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {pendCount > 0 && tab !== 'cadastro' && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida"><CircleAlert className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{[pend.tickers.length && `Falta o CNPJ de ${pend.tickers.length === 1 ? '1 ativo' : `${pend.tickers.length} ativos`} (${pend.tickers.slice(0, 4).join(', ')}${pend.tickers.length > 4 ? '…' : ''})`, pend.brokers.length && `${pend.brokers.length === 1 ? '1 corretora' : `${pend.brokers.length} corretoras`} sem cadastro`].filter(Boolean).join(' e ')} — a discriminação sai incompleta</span>
          <Button variant="link" size="xs" className="h-auto p-0 text-s-duvida underline" onClick={() => setTab('cadastro')}>Completar cadastro</Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={v => setTab(v as Tab)}>
        <div className="max-w-full overflow-x-auto">
          <TabsList aria-label="Partes da declaração" className="max-sm:grid max-sm:h-auto! max-sm:w-full max-sm:grid-cols-2">
            {tabs.map(([t, l]) => <TabsTrigger key={t} value={t}>{l}{t === 'cadastro' && pendCount > 0 && <Badge className="h-4 min-w-4 rounded-full bg-s-duvida px-1 text-2xs text-background">{pendCount}</Badge>}</TabsTrigger>)}
          </TabsList>
        </div>
      </Tabs>

      {tab === 'bens' && (bens.length === 0 && rf.length === 0 && fisicos.length === 0 ? <div className={INFO}>Nenhum ativo em bolsa nem bem cadastrado em 31/12/{year - 1} ou 31/12/{year}.</div> : (
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex h-full min-w-0 flex-col gap-3">
            {CLASSES.map(c => {
              const list = bens.filter(b => b.assetType === c)
              if (!list.length) return null
              return (
                <Group key={c} title={`${BEM_CODES[c].classe} · Grupo ${BEM_CODES[c].grupo} · Código ${BEM_CODES[c].codigo}`} cents={list.reduce((s, b) => s + b.costCents, 0)}>
                  {list.map(b => {
                    const { issuer: i, status } = emissor(b)
                    return (
                      <div key={b.ticker} className={cn(ROW, 'py-1.5', sel?.ticker === b.ticker && 'bg-accent')}>
                        <Badge variant="outline" className="shrink-0 font-mono tabular-nums">{BEM_CODES[c].grupo}·{BEM_CODES[c].codigo}</Badge>
                        <Button variant="ghost" className="h-auto min-w-0 flex-1 cursor-pointer justify-start gap-3 px-1 py-1 text-left font-normal whitespace-normal" aria-pressed={sel?.ticker === b.ticker} onClick={() => setPicked(b.ticker)}>
                          <span className="contents max-sm:hidden"><Avatar b={b} /></span>
                          <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{b.ticker}{b.oldTickers.length > 0 && <span className="font-normal text-muted-foreground"> (antes {b.oldTickers.join(', ')})</span>}</span>
                            <span className="truncate text-xs text-muted-foreground">{i ? <span>{i.name}</span> : <span className="text-s-duvida">CNPJ não cadastrado</span>} <span>· {b.qty > 0 ? `${String(b.qty).replace('.', ',')} ${c === 'Ação' ? 'ações' : 'cotas'}` : `vendida em ${year}`}</span></span></span>
                        </Button>
                        <span className="hidden w-44 shrink-0 items-center justify-end gap-1 font-mono text-xs tabular-nums text-muted-foreground xl:flex">{i ? <><span className="truncate">{i.cnpj}</span><CopyButton text={i.cnpj} what={`CNPJ de ${b.ticker}`} /></> : '—'}</span>
                        <Val cents={b.costCents} prev={b.costPrevCents} />
                        <Badge variant="outline" className={cn('w-16 shrink-0 justify-center', STATUS_BEM[status])}>{status}</Badge>
                      </div>
                    )
                  })}
                </Group>
              )
            })}
            {(Object.keys(RF_CODES) as TipoRf[]).map(t => {
              const list = rf.filter(b => b.tipo === t)
              if (!list.length) return null
              return (
                <Group key={t} title={`${RF_CODES[t].classe} · Grupo ${RF_CODES[t].grupo} · Código ${RF_CODES[t].codigo}`} cents={list.reduce((s, b) => s + b.appliedCents, 0)}>
                  {list.map(b => (
                    <div key={b.key} className={ROW}>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{b.name}</span>
                        <span className="text-xs text-muted-foreground"><span>{b.qty > 0 ? `${String(Math.round(b.qty * 100) / 100).replace('.', ',')} títulos` : `resgatado em ${year}`}</span>{b.partial && <span className="text-s-duvida"> · faltam compras antigas na Movimentação: confira o aplicado</span>}</span></span>
                      <Val cents={b.appliedCents} prev={b.appliedPrevCents} />
                      <CopyButton text={discriminacaoRf(b, year, brokers)} label="Discriminação" what={`discriminação de ${b.name}`} small />
                    </div>
                  ))}
                </Group>
              )
            })}
            {(Object.keys(KIND) as PossessionKind[]).map(k => {
              const list = fisicos.filter(b => b.p.kind === k)
              if (!list.length) return null
              return (
                <Group key={k} title={`${KIND[k].label} · Grupo ${KIND[k].grupo} · Código ${KIND[k].codigo}`} cents={list.reduce((s, b) => s + b.cents, 0)}>
                  {list.map(({ p, cents, prevCents }) => (
                    <div key={p.id} className={ROW}>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{p.name}</span>
                        <span className="text-xs text-muted-foreground">{p.installmentCents != null ? 'financiado: entrada e parcelas pagas até 31/12' : 'custo de aquisição'}</span></span>
                      <Val cents={cents} prev={prevCents} />
                      <CopyButton text={irDiscriminacao(p, year)} label="Discriminação" what={`discriminação de ${p.name}`} small />
                    </div>
                  ))}
                </Group>
              )
            })}
            {fisicos.length > 0 && <p className="text-xs text-muted-foreground">
              Bens de Meus bens pelo custo de aquisição, não pelo valor de mercado. Financiado entra pelo que foi pago até 31/12 (entrada + parcelas), e o financiamento do próprio bem não vai em Dívidas e Ônus.
              Localização {LOCALIZACAO}. Confira grupo e código no programa da Receita.
            </p>}
            {rf.length > 0 && <p className="text-xs text-muted-foreground">
              Renda fixa pelo valor aplicado ainda em aberto em 31/12 (custo de aquisição), só pelo que a Movimentação da B3 mostra. Localização {LOCALIZACAO}.
              CNPJ: o do emissor ou da instituição, como no informe de rendimentos; no Tesouro Direto pode ficar em branco.
              Debênture incentivada é isenta e vai no código 03 (isentos). Confira grupo e código no programa da Receita.
            </p>}
          </div>
          {sel && (() => {
            const i = issuerOf(sel)
            const text = discriminacao(sel, year, i, brokers)
            // [rótulo, o que copia, o que aparece]: o valor copiado é sempre o real, mesmo com o olhinho ligado
            const fields: [string, string, string][] = [['Grupo / Código', BEM_CODES[sel.assetType].label, ''], ['Localização', LOCALIZACAO, ''], ['CNPJ', i?.cnpj ?? 'não cadastrado', ''], ['Código de negociação', sel.ticker, ''],
              [`Situação 31/12/${year - 1}`, editCents(sel.costPrevCents), formatCents(sel.costPrevCents)], [`Situação 31/12/${year}`, editCents(sel.costCents), formatCents(sel.costCents)]]
            return (
              <Card className="h-full min-w-0 p-4">
                <div className="flex flex-col gap-3 lg:sticky lg:top-4">
                  <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><Avatar b={sel} size={26} /><b className="text-sm text-foreground">{sel.ticker}</b></span><span className="text-xs text-muted-foreground">copie campo a campo</span></div>
                  <div className="flex flex-col">
                    {fields.map(([k, v, shown]) => (
                      <div key={k} className="flex items-center gap-2 border-t py-1.5 text-sm first:border-t-0">
                        <span className="w-32 shrink-0 text-xs text-muted-foreground">{k}</span>
                        <span className={cn('min-w-0 flex-1 truncate font-mono text-foreground', v === 'não cadastrado' && 'font-sans text-s-duvida')}>{shown || v}</span>
                        {v !== 'não cadastrado' && <CopyButton text={v} what={k} />}
                      </div>
                    ))}
                  </div>
                  <div className="rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground">{text}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">custo médio, não valor de mercado</span><CopyButton text={text} label="Copiar discriminação" what="discriminação" primary /></div>
                </div>
              </Card>
            )
          })()}
        </div>
      ))}

      {tab === 'rendimentos' && <Rendimentos rendimentos={[...rendimentos, ...rendimentosRf]} isento20={isento20} />}
      {tab === 'rv' && <RendaVariavel rv={rv} year={year} />}
      {tab === 'cadastro' && (
        <Cadastro issuers={cadastro} brokers={brokers} pending={pend} onChanged={reloadCad}
          tickers={cadTickers}
          brokerCodes={[...new Set([...data.trades.map(t => t.broker), ...data.rfMoves.flatMap(m => rfInstitution(m) ?? []).map(normalizeBroker)])].sort()} />
      )}
    </div>
  )
}
