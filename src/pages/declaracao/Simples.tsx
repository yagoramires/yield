import { ChevronLeft, ChevronRight, CircleAlert, Info } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Broker, Issuer } from '../../domain/records'
import { BEM_CODES, bensDoAno, camposDoItem, camposDoRendimento, discriminacaoRf, emissorDoBem, LOCALIZACAO, lucroIsentoDoAno, pendencias, RF_CODES, rendaFixaDoAno, rendaVariavelDoAno, rendimentosDoAno, rendimentosRfDoAno, type Bem, type LinhaRendimento, type Rendimento } from '../../domain/declaracao'
import { comConhecidos } from '../../domain/cnpjConhecidos'
import { rfInstitution } from '../../domain/rendaFixa'
import { irDiscriminacao, irSituacao, KIND } from '../../domain/bens'
import { normalizeBroker } from '../../domain/ledger'
import { editCents, formatBRL } from '../../domain/money'
import { todayISO, useData } from '../../state/DataProvider'
import { Cadastro } from './Cadastro'
import { CopiarPrograma, type Passo } from './Copy'
import { errText } from '../../domain/text'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { PageHeader } from '@/components/PageHeader'

/**
 * Pré-declaração. `embedded`: dentro de "Imposto de Renda", que já tem o título da tela.
 * `onProgresso` recebe o % pronto (a aba mostra). A tela é o passo a passo na ordem das fichas do programa; o cadastro de CNPJs abre ao lado.
 */
/** Declaração do modo simples: o passo a passo para copiar no programa, sem as abas. */
export function DeclaracaoSimples({ embedded = false, onProgresso }: { embedded?: boolean; onProgresso?: (pct: number) => void }) {
  const { api, data, derived, bens: meusBens } = useData()
  const thisYear = Number(todayISO().slice(0, 4))
  const firstYear = Math.min(thisYear - 1, ...data.trades.map(t => Number(t.settleDate.slice(0, 4))), ...data.rfMoves.map(m => Number(m.date.slice(0, 4))))
  const [year, setYear] = useState(thisYear - 1)
  const [cad, setCad] = useState<{ issuers: Issuer[]; brokers: Broker[] }>({ issuers: [], brokers: [] })
  const [error, setError] = useState<string | null>(null)
  const [cadOpen, setCadOpen] = useState(false)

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
  const darf = [...rv.comum, ...rv.fii].reduce((s, l) => s + l.darfPaidCents, 0)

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
  const cadTickers = useMemo(() => [...new Set([...data.trades.map(t => t.ticker), ...data.dividends.map(d => d.ticker)])].sort().map(ticker => ({ ticker, cls: types.get(ticker) ?? '' })), [data.trades, data.dividends, types])


  const yearNav = (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="ghost" size="icon-sm" aria-label="Ano anterior" disabled={year <= firstYear} onClick={() => { setYear(year - 1) }}><ChevronLeft aria-hidden /></Button>
      <b className="text-sm font-semibold text-foreground">Ano-calendário {year}</b>
      <Button variant="ghost" size="icon-sm" aria-label="Próximo ano" disabled={year >= thisYear} onClick={() => { setYear(year + 1) }}><ChevronRight aria-hidden /></Button>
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
  // renda fixa e Meus bens: mesmos campos do programa, sem CNPJ (o da instituição está no informe)
  const camposBem = (grupo: string, codigo: string, texto: string, prev: number, cur: number, conferir = false) => {
    const onde = (campo: string) => `Bens e Direitos › Novo › ${campo}`
    return [
      { campo: 'Grupo', valor: grupo, ondeColar: onde('Grupo') }, { campo: 'Código', valor: codigo, ondeColar: onde('Código') },
      { campo: 'Discriminação', valor: texto, ondeColar: onde('Discriminação') },
      { campo: `Situação em 31/12/${year - 1}`, valor: editCents(prev), ondeColar: onde(`Situação em 31/12/${year - 1}`) },
      { campo: `Situação em 31/12/${year}`, valor: editCents(cur), ondeColar: onde(`Situação em 31/12/${year}`), ...(conferir && { conferir: true }) },
    ]
  }
  const passos: Passo[] = [
    ...rendTodos.filter(r => ['09', '99', '12'].includes(r.linha)).map(r => rendPasso(r, 'Rendimentos isentos')),
    ...(isento20 > 0 ? [{ id: 'r|20', ficha: 'Rendimentos isentos', titulo: 'Ações até R$ 20 mil/mês', sub: `${mesesIsentos} ${mesesIsentos === 1 ? 'mês' : 'meses'}`, codigo: '20',
      campos: [{ campo: 'Tipo de rendimento', valor: '20 – Ganhos líquidos em operações no mercado à vista de ações negociadas em bolsas de valores nas alienações realizadas até R$ 20.000,00 em cada mês', ondeColar: 'Rendimentos isentos › Novo › Tipo de rendimento' },
        { campo: 'Valor', valor: editCents(isento20), ondeColar: 'Rendimentos isentos › Novo › Valor' }] }] : []),
    ...rendTodos.filter(r => r.linha === '10' || r.linha === '06').map(r => rendPasso(r, 'Tributação exclusiva')),
    ...bens.map(b => ({ id: `b|${b.ticker}`, ficha: 'Bens e Direitos', titulo: b.ticker, sub: emissor(b).issuer?.name ?? 'CNPJ não cadastrado', codigo: `${BEM_CODES[b.assetType].grupo}·${BEM_CODES[b.assetType].codigo}`, campos: camposDoItem(b, year, emissor(b), brokers) })),
    ...rf.map(b => ({ id: `rf|${b.key}`, ficha: 'Bens e Direitos', titulo: b.name, sub: b.partial ? 'faltam compras antigas: confira o aplicado' : RF_CODES[b.tipo].classe, codigo: `${RF_CODES[b.tipo].grupo}·${RF_CODES[b.tipo].codigo}`,
      campos: camposBem(RF_CODES[b.tipo].grupo, RF_CODES[b.tipo].codigo, discriminacaoRf(b, year, brokers), b.appliedPrevCents, b.appliedCents, b.partial) })),
    ...fisicos.map(({ p, cents, prevCents }) => ({ id: `p|${p.id}`, ficha: 'Bens e Direitos', titulo: p.name, sub: KIND[p.kind].label, codigo: `${KIND[p.kind].grupo}·${KIND[p.kind].codigo}`,
      campos: camposBem(KIND[p.kind].grupo, KIND[p.kind].codigo, irDiscriminacao(p, year), prevCents, cents) })),
  ]

  const info = (
    <TooltipProvider><Tooltip>
      <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="O que entra na pré-declaração"><Info aria-hidden /></Button></TooltipTrigger>
      <TooltipContent className="max-w-80 text-xs">
        Entra: ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 e os imóveis e veículos de Bens, pelo custo de aquisição (financiado, pelo que já foi pago até 31/12).
        Fica de fora: conta corrente, poupança, renda fixa fora da B3, exterior, cripto e previdência; para esses, use o informe de cada instituição. Localização {LOCALIZACAO}.
      </TooltipContent>
    </Tooltip></TooltipProvider>
  )
  const cadButton = <Button size="sm" variant="outline" onClick={() => setCadOpen(true)}>Cadastro de CNPJs{pendCount > 0 && <Badge className="ml-1 h-4 min-w-4 rounded-full bg-s-duvida px-1 text-2xs text-background">{pendCount}</Badge>}</Button>

  return (
    <div className="flex flex-col gap-4">
      {embedded
        ? <div className="flex flex-wrap items-center justify-between gap-3">{yearNav}{cadButton}</div>
        : <PageHeader title="Declaração de IR" subtitle={yearNav} actions={cadButton} className="mb-0" />}
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {pendCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida"><CircleAlert className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{[pend.tickers.length && `Falta o CNPJ de ${pend.tickers.length === 1 ? '1 ativo' : `${pend.tickers.length} ativos`} (${pend.tickers.slice(0, 4).join(', ')}${pend.tickers.length > 4 ? '…' : ''})`, pend.brokers.length && `${pend.brokers.length === 1 ? '1 corretora' : `${pend.brokers.length} corretoras`} sem cadastro`].filter(Boolean).join(' e ')} — a discriminação sai incompleta</span>
          <Button variant="link" size="xs" className="h-auto p-0 text-s-duvida underline" onClick={() => setCadOpen(true)}>Completar cadastro</Button>
        </div>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1 truncate text-sm font-semibold text-foreground">Sua declaração de {year + 1} está {pct}% pronta{info}</span>
            <span className="truncate text-xs text-muted-foreground">{pronto} de {totalItens} itens montados com o que o yield já sabe · bens {formatBRL(total)} em 31/12 (era {formatBRL(totalPrev)}) · DARF pago {formatBRL(darf)}</span>
          </div>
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

      <CopiarPrograma key={year} passos={passos} />

      <Sheet open={cadOpen} onOpenChange={setCadOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader><SheetTitle>Cadastro de CNPJs</SheetTitle><SheetDescription>empresas, fundos e corretoras que vão na discriminação</SheetDescription></SheetHeader>
          <div className="px-4 pb-4">
            <Cadastro issuers={cadastro} brokers={brokers} pending={pend} onChanged={reloadCad}
              tickers={cadTickers}
              brokerCodes={[...new Set([...data.trades.map(t => t.broker), ...data.rfMoves.flatMap(m => rfInstitution(m) ?? []).map(normalizeBroker)])].sort()} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
