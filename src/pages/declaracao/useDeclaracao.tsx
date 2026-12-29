import { CircleAlert } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Broker, Issuer } from '../../domain/records'
import { BEM_CODES, bensDoAno, camposDoBem, camposDoItem, camposDoRendimento, discriminacaoRf, emissorDoBem, LOCALIZACAO, lucroIsentoDoAno, pendencias, RENDIMENTO_LABEL, RF_CODES, rendaFixaDoAno, rendaVariavelDoAno, rendimentosDoAno, rendimentosRfDoAno, type Bem, type LinhaRendimento, type Rendimento } from '../../domain/declaracao'
import { comConhecidos } from '../../domain/cnpjConhecidos'
import { rfInstitution } from '../../domain/rendaFixa'
import { irDiscriminacao, irSituacao, KIND } from '../../domain/bens'
import { normalizeBroker } from '../../domain/ledger'
import { editCents } from '../../domain/money'
import { errText } from '../../domain/text'
import { todayISO, useData } from '../../state/DataProvider'
import { Cadastro } from './Cadastro'
import type { Passo } from './Copy'
import { AnoNav } from '../../ui/AnoNav'
import { Badge } from '@/components/ui/badge'
import { Barra } from '@/components/Barra'
import { Button } from '@/components/ui/button'
import { HeroCard, HeroLinhas } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { Carregando } from '@/components/Carregando'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

/** Tudo o que a pré-declaração calcula, igual nos modos simples e completo: cada tela só escolhe o que mostrar. */
export function useDeclaracao() {
  const { api, data, derived, bens: meusBens } = useData()
  const thisYear = Number(todayISO().slice(0, 4))
  const firstYear = Math.min(thisYear - 1, ...data.trades.map(t => Number(t.settleDate.slice(0, 4))), ...data.rfMoves.map(m => Number(m.date.slice(0, 4))))
  const [year, setYear] = useState(thisYear - 1)
  const [cad, setCad] = useState<{ issuers: Issuer[]; brokers: Broker[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reloadCad = useCallback(async () => { setCad(await api.irRepo.loadCadastro()) }, [api])
  useEffect(() => { reloadCad().catch(e => setError(`Não foi possível ler o cadastro: ${errText(e)}`)) }, [reloadCad])

  const carregando = !cad && !error
  const cadastro = new Map((cad?.issuers ?? []).map(i => [i.ticker, i]))
  // CNPJ que a pessoa não cadastrou vem da lista conhecida
  const issuers = comConhecidos(cadastro)
  const brokers = new Map((cad?.brokers ?? []).map(b => [b.code, b]))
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
  const pendCount = carregando ? 0 : pend.tickers.length + pend.brokers.length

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
  // lucro todo isento já vai no passo a passo (código 20): só o resto pede a ficha de Renda variável
  const mesesRvFora = mesesRv.filter(m => m.incomplete || m.fii.resultCents !== 0 || m.comum.resultCents !== m.comum.exemptProfitCents).length
  const mesesIsentos = derived.tax.filter(m => m.month.startsWith(`${year}-`) && m.comum.exemptProfitCents > 0).length
  const fichas: [string, { pronto: number; total: number }][] = [
    ['Bens e Direitos', conta([...bens.map(b => emissor(b).status === 'ok'), ...rf.map(b => !b.partial), ...fisicos.map(() => true)])],
    ['Rendimentos isentos', conta([...['09', '99'].flatMap(l => porLinha(l as LinhaRendimento).map(r => r.cnpj !== null)), ...porLinha('12').map(r => r.cnpj !== null), ...(isento20 > 0 ? [true] : [])])],
    ['Tributação exclusiva', conta([...porLinha('10').map(r => r.cnpj !== null), ...porLinha('06').map(r => r.cnpj !== null)])],
    ['Renda variável', conta(mesesRv.map(m => !m.incomplete))],
  ]
  const pronto = fichas.reduce((s, [, f]) => s + f.pronto, 0), totalItens = fichas.reduce((s, [, f]) => s + f.total, 0)
  const pct = totalItens ? Math.floor((pronto / totalItens) * 100) : 100
  const cadTickers = useMemo(() => [...new Set([...data.trades.map(t => t.ticker), ...data.dividends.map(d => d.ticker)])].sort(), [data.trades, data.dividends])
  const brokerCodes = [...new Set([...data.trades.map(t => t.broker), ...data.rfMoves.flatMap(m => rfInstitution(m) ?? []).map(normalizeBroker)])].sort()

  // passo a passo na ordem das fichas do programa: isentos, exclusiva, bens
  const rendPasso = (r: Rendimento, ficha: string): Passo => ({
    id: `r|${r.linha}|${r.payerKey}`, ficha, titulo: r.name ?? r.tickers.join(', '), sub: r.name ? r.tickers.join(', ') : '', codigo: r.linha, cents: r.cents,
    detalhe: [RENDIMENTO_LABEL[r.linha], r.name && r.tickers.join(', ')].filter(Boolean).join(', '),
    campos: camposDoRendimento(r, r.cnpj || r.tickers.length !== 1 ? undefined : sugestao(r.tickers[0])),
  })
  // CNPJ sugerido também pelo ticker antigo de uma mudança de ticker
  const sugestao = (t: string) => { const b = bens.find(x => x.ticker === t || x.oldTickers.includes(t)); return (b ? emissor(b) : emissorDoBem(t, cadastro)).issuer }
  const local = { campo: 'Localização', valor: LOCALIZACAO, ondeColar: '' }
  const passos = (): Passo[] => [
    ...rendTodos.filter(r => ['09', '99', '12'].includes(r.linha)).map(r => rendPasso(r, 'Rendimentos isentos')),
    ...(isento20 > 0 ? [{ id: 'r|20', ficha: 'Rendimentos isentos', titulo: 'Ações até R$ 20 mil/mês', sub: `${mesesIsentos} ${mesesIsentos === 1 ? 'mês' : 'meses'}`, codigo: '20', cents: isento20, detalhe: '20 – Vendas de até R$ 20 mil no mês',
      campos: [{ campo: 'Tipo de rendimento', valor: '20 – Ganhos líquidos em operações no mercado à vista de ações negociadas em bolsas de valores nas alienações realizadas até R$ 20.000,00 em cada mês', ondeColar: 'Rendimentos isentos › Novo › Tipo de rendimento' },
        { campo: 'Valor', valor: editCents(isento20), ondeColar: 'Rendimentos isentos › Novo › Valor' }] }] : []),
    ...rendTodos.filter(r => r.linha === '10' || r.linha === '06').map(r => rendPasso(r, 'Tributação exclusiva')),
    ...bens.map(b => ({ id: `b|${b.ticker}`, ficha: 'Bens e Direitos', titulo: b.ticker, sub: emissor(b).issuer?.name ?? 'CNPJ não cadastrado', codigo: `${BEM_CODES[b.assetType].grupo}·${BEM_CODES[b.assetType].codigo}`, campos: camposDoItem(b, year, emissor(b), brokers), cents: b.costCents,
      detalhe: [`Grupo ${BEM_CODES[b.assetType].grupo} / ${BEM_CODES[b.assetType].codigo}`, b.qty === 0 && `vendida em ${year}`, b.oldTickers.length > 0 && `antes ${b.oldTickers.join(', ')}`].filter(Boolean).join(', '),
      extras: [local, { campo: 'Código de negociação', valor: b.ticker, ondeColar: '' }] })),
    ...rf.map(b => ({ id: `rf|${b.key}`, ficha: 'Bens e Direitos', titulo: b.name, sub: b.partial ? 'faltam compras antigas: confira o aplicado' : RF_CODES[b.tipo].classe, codigo: `${RF_CODES[b.tipo].grupo}·${RF_CODES[b.tipo].codigo}`, cents: b.appliedCents, extras: [local],
      detalhe: `Grupo ${RF_CODES[b.tipo].grupo} / ${RF_CODES[b.tipo].codigo}${b.partial ? ', faltam compras antigas: confira o aplicado' : ''}`,
      campos: camposDoBem(year, { ...RF_CODES[b.tipo], texto: discriminacaoRf(b, year, brokers), prevCents: b.appliedPrevCents, cents: b.appliedCents, conferir: b.partial }) })),
    ...fisicos.map(({ p, cents, prevCents }) => ({ id: `p|${p.id}`, ficha: 'Bens e Direitos', titulo: p.name, sub: KIND[p.kind].label, codigo: `${KIND[p.kind].grupo}·${KIND[p.kind].codigo}`, cents, extras: [local],
      detalhe: `Grupo ${KIND[p.kind].grupo} / ${KIND[p.kind].codigo}, ${p.installmentCents != null ? 'entrada e parcelas pagas até 31/12' : 'custo de aquisição'}`,
      campos: camposDoBem(year, { ...KIND[p.kind], texto: irDiscriminacao(p, year), prevCents, cents }) })),
  ]

  // dividendo de BDR não tem ficha no passo a passo (é renda do exterior); a tela completa mostra à parte
  const exterior = (): Passo[] => porLinha('bdr').map(r => { const p = rendPasso(r, 'Rendimentos do exterior'); return { ...p, campos: p.campos.filter(c => c.campo !== 'Tipo de rendimento') } })

  return {
    carregando, exterior, year, setYear, firstYear, thisYear, error, cadastro, brokers, bens, issuerOf, rf, fisicos, rv, darf, total, totalPrev, mesesRvFora,
    pend, pendCount, porLinha, fichas, pronto, totalItens, pct, cadTickers, brokerCodes, reloadCad, passos,
  }
}
type Decl = ReturnType<typeof useDeclaracao>

/** O ano e o cadastro no cabeçalho da tela, e o cadastro de CNPJs que abre ao lado. */
export function TopoDaDeclaracao({ d, topo, aberto, onAberto }: { d: Decl; topo: HTMLElement | null; aberto: boolean; onAberto(v: boolean): void }) {
  const { year, setYear, firstYear, thisYear } = d
  return <>
    {topo && createPortal(<>
      <AnoNav year={year + 1} onPrev={year > firstYear ? () => setYear(year - 1) : undefined} onNext={year < thisYear ? () => setYear(year + 1) : undefined} />
      <BotaoCadastro d={d} onClick={() => onAberto(true)} className="max-sm:hidden" />
    </>, topo)}
    <Sheet open={aberto} onOpenChange={onAberto}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader><SheetTitle>Cadastro e CNPJs</SheetTitle><SheetDescription>Empresas, fundos e corretoras que vão na discriminação.</SheetDescription></SheetHeader>
        <div className="px-4 pb-6">
          <Cadastro issuers={d.cadastro} brokers={d.brokers} pending={d.pend} onChanged={d.reloadCad} tickers={d.cadTickers} brokerCodes={d.brokerCodes} />
        </div>
      </SheetContent>
    </Sheet>
  </>
}

export const BotaoCadastro = ({ d, onClick, className }: { d: Decl; onClick(): void; className?: string }) =>
  <Button variant="outline" className={className} onClick={onClick}>Cadastro e CNPJs{d.pendCount > 0 && <Badge variant="aviso">{d.pendCount}</Badge>}</Button>

/** O quanto da declaração já está pronto, e os bens em 31/12. */
export function BlocoDaDeclaracao({ d: { carregando, year, pct, pronto, totalItens, total, totalPrev } }: { d: Decl }) {
  return (
    <HeroCard label={`Declaração de ${year + 1}, ano-calendário ${year}`} value={carregando ? <Skeleton className="h-12 w-64" /> : totalItens ? `${pct}% pronta` : 'Nada ainda'}
      side={<HeroLinhas items={[{ label: `Bens em 31/12/${year}`, value: <Money cents={total} /> }, { label: 'Um ano antes', value: <Money cents={totalPrev} /> }]} />}
      foot={carregando ? <Carregando label="Lendo o cadastro de CNPJs…" className="flex flex-col gap-2.5"><Skeleton className="h-2 w-full rounded-full" /><Skeleton className="my-0.5 h-3 w-72" /></Carregando> : <div className="flex flex-col gap-2.5">
        {totalItens > 0 && <Barra real={pct} plan={100} label="Declaração pronta" />}
        {/* pronto = o yield montou o item; se está certo, só o informe diz */}
        <p className="text-xs text-muted-foreground">{totalItens ? `${pronto} de ${totalItens} itens montados com o que o yield já sabe. Confira com os informes antes de enviar.` : `O yield não tem nada de ${year} para a declaração. Confira os informes dos bancos e corretoras.`}</p>
      </div>} />
  )
}

export function PendenciaCnpj({ pend, onCompletar }: { pend: Decl['pend']; onCompletar(): void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-aviso px-4 py-3 text-sm text-s-duvida"><CircleAlert className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{[pend.tickers.length && `Falta o CNPJ de ${pend.tickers.length === 1 ? '1 ativo' : `${pend.tickers.length} ativos`} (${pend.tickers.slice(0, 4).join(', ')}${pend.tickers.length > 4 ? '…' : ''})`, pend.brokers.length && `${pend.brokers.length === 1 ? '1 corretora' : `${pend.brokers.length} corretoras`} sem cadastro`].filter(Boolean).join(' e ')}: a discriminação sai incompleta</span>
      <Button variant="link" size="xs" className="h-auto p-0 text-s-duvida underline" onClick={onCompletar}>Completar cadastro</Button>
    </div>
  )
}
