import { ChartNoAxesCombined, ChevronRight, HandCoins, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { HeroCard } from '@/components/HeroCard'
import { KpiCard } from '@/components/KpiCard'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { Sparkline } from '@/components/Sparkline'
import { StackedBar } from '@/components/StackedBar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { DARF_CODE } from '../domain/darf'
import { valueByMonth } from '../domain/evolucao'
import { addMonths, monthOf } from '../domain/money'
import { goalsFor, investido } from '../domain/orcamento'
import { rfJurosByMonth } from '../domain/rendaFixa'
import { cdiIndex, closeIndex, portfolioIndex } from '../domain/rentabilidade'
import { brDay, monthName } from '../domain/text'
import { todayISO, useData } from '../state/DataProvider'
import { useHideValues } from '../ui/HideValues'
import { useViewMode } from '../ui/mode'
import { classVar } from './carteira/build'
import { pct, sign, when } from './carteira/fmt'
import type { SectionId } from './configuracoes/secoes'
import { spentByMonth } from './lancamentos/build'
import { useCats } from './lancamentos/cats'
import { classLabel, comprasExterior, dividendsByMonth, investidoEResultado, moneyBuckets, passiveCoverage, primeiroMes, recebidoByMonth, serieAportes, topPositions, valorPorMes } from './resumoInvestimentos/build'
import { Evolucao } from './resumoInvestimentos/Evolucao'
import { PrimeiroMilhao } from './resumoInvestimentos/PrimeiroMilhao'
import { useHist } from './resumoInvestimentos/Rentabilidade'

const monLabel = (m: string) => `${monthName(m).slice(0, 3).toLowerCase()}/${m.slice(2, 4)}`
// índice base 100 → "+6,3%"
const idxPct = (v: number | null) => (v === null ? null : pct((v - 100) / 100))
const lastOf = (vs: (number | null)[]) => [...vs].reverse().find((v): v is number => v !== null) ?? null
const tone = (v: number | null) => (v === null || v === 0 ? '' : v > 0 ? 'text-pos' : 'text-destructive')

/** Linha do card "Em <mês>": rótulo, detalhe cinza, selo opcional e valor à direita. */
function FlowRow({ label, detail, badge, value, onClick }: { label: string; detail?: ReactNode; badge?: ReactNode; value: ReactNode; onClick?(): void }) {
  const body = (
    <>
      <span className="min-w-0 flex-1"><span className="text-foreground">{label}</span>{detail && <span className="ml-2 text-xs text-muted-foreground">{detail}</span>}</span>
      {badge}
      <span className="shrink-0 text-right">{value}</span>
    </>
  )
  const cls = 'flex w-full items-center gap-3 border-b py-2.5 text-left text-sm last:border-0'
  return onClick ? <Button type="button" variant="ghost" className={cn(cls, 'h-auto justify-start rounded-none px-0 font-normal whitespace-normal hover:bg-accent/40 has-[>svg]:px-0 dark:hover:bg-accent/40')} onClick={onClick}>{body}</Button> : <div className={cls}>{body}</div>
}

export function ResumoInvestimentos({ onOpenCarteira, onOpenImposto, onOpenNotas, onOpenProventos, onOpenSettings }: {
  onOpenCarteira(cls?: string): void; onOpenImposto(): void; onOpenNotas(): void; onOpenProventos(month: string): void; onOpenSettings(at?: SectionId): void
}) {
  const { data, derived, refreshing, refreshQuotesNow, gastos, orcamento } = useData()
  const { portfolio: p, darfs } = derived
  const { brl } = useHideValues()
  const { spendCat } = useCats()
  const simples = useViewMode() === 'simples'
  const today = todayISO()
  const thisMonth = monthOf(today)
  const bolsaTrades = data.trades.filter(t => t.assetType !== 'ETF RF')
  const months = Array.from({ length: 13 }, (_, i) => addMonths(thisMonth, i - 12))
  const { exterior } = comprasExterior(p)
  const inicio = primeiroMes({ ...data, exterior })
  const { hist, error: histError } = useHist(bolsaTrades, data.events, inicio && inicio < months[0] ? inicio : months[0], thisMonth)
  const lastQuote = data.quotes.filter(q => q.source === 'yahoo').map(q => q.fetchedAt).sort().at(-1)

  const header = (
    <PageHeader title="Resumo" subtitle={lastQuote ? `Cotações do Yahoo de ${when(lastQuote)} · atraso de ~15 min` : 'Sem cotações do Yahoo ainda'}
      actions={<Button variant="outline" size="sm" disabled={refreshing} onClick={() => void refreshQuotesNow()}><RefreshCw className={cn(refreshing && 'animate-spin')} />{refreshing ? 'Atualizando…' : 'Atualizar cotações'}</Button>} />
  )
  if (!data.trades.length && !data.manualAssets.length && !data.bankInvestments.length && !data.dividends.length && !data.rfMoves.length && !data.rfPositions.length && !data.cryptoBalances.length) {
    return (
      <>
        {header}
        <Card className="gap-2 p-5">
          <b className="text-foreground">Ainda não há investimentos por aqui</b>
          <p className="text-sm text-muted-foreground">Importe os relatórios da B3 em Configurações ou lance suas compras em Notas.</p>
          <div className="mt-2 flex flex-wrap gap-2"><Button onClick={() => onOpenSettings('importar')}>Ir para Configurações</Button><Button variant="outline" onClick={onOpenNotas}>Abrir Notas</Button></div>
        </Card>
      </>
    )
  }

  const { investidoCents, resultadoCents } = investidoEResultado(p, data, thisMonth)
  // tudo o que já foi pago desde o início: proventos da bolsa e juros da renda fixa
  const [recebidoCents] = recebidoByMonth(data.dividends, data.rfMoves, today, 1)
  const comProventos = resultadoCents + recebidoCents

  // 12 meses: bolsa (Dietz modificado) × CDI × Ibovespa, os três em base 100
  const idx = hist ? {
    carteira: portfolioIndex(bolsaTrades, data.events, data.dividends, hist.closes, months),
    cdi: cdiIndex(hist.cdi, months),
    ibov: hist.ibov.size ? closeIndex(hist.ibov, months) : null,
  } : null
  const last12 = idx && { carteira: lastOf(idx.carteira), cdi: lastOf(idx.cdi), ibov: idx.ibov && lastOf(idx.ibov) }

  const serie12 = serieAportes({ ...data, exterior }, thisMonth, 13), { total: pocketLine } = serie12
  const valor12 = hist ? valorPorMes(serie12, valueByMonth(bolsaTrades, data.events, hist.closes, months)) : pocketLine
  const aportado12 = pocketLine[12] - pocketLine[0]

  // Onde está
  const buckets = moneyBuckets(p, { cryptoAt: data.cryptoBalances.find(c => c.qty > 0)?.fetchedAt ?? null, dollarCents: data.quotes.find(q => q.symbol === 'BRL=X')?.priceCents ?? null })
  const maior = [...buckets].sort((a, b) => b.valueCents - a.valueCents)[0]
  const bucketColor = (k: string) => classVar(k === 'bolsa' ? 'Ação' : k)
  const bench = (k: string) => (!last12 ? null
    : k === 'bolsa' ? [last12.carteira !== null && `12m ${idxPct(last12.carteira)}`, last12.ibov != null && `Ibov ${idxPct(last12.ibov)}`].filter(Boolean).join(' · ')
    : k === 'renda_fixa' && last12.cdi !== null ? `CDI ${idxPct(last12.cdi)}` : null)

  // Em <mês>
  const goals = goalsFor(orcamento.data.goals, orcamento.data.months, thisMonth, gastos.data.categories)
  const inv = investido(orcamento.data.lines, gastos.data.txns, gastos.categorize, thisMonth, goals, new Set(orcamento.data.reservas))
  const hasBank = gastos.data.txns.length > 0
  // sem extrato do banco, o aporte que o app vê é a compra na bolsa
  const buys = data.trades.filter(t => t.side === 'C' && t.tradeDate.startsWith(thisMonth))
  const buysCents = buys.reduce((s, t) => s + t.qty * t.priceCents + t.feesCents, 0)
  const divsNow = dividendsByMonth(data.dividends, thisMonth, 1)[0].byKind
  const juros = rfJurosByMonth(data.rfMoves, thisMonth, 12)
  const juros12m = juros.reduce((s, m) => s + m.cents, 0)
  const provNow = divsNow.Rendimento + divsNow.Dividendo + divsNow.JCP + juros[juros.length - 1].cents
  const coverage = hasBank ? passiveCoverage(p.dividends12mCents + juros12m, spentByMonth(gastos.data.txns, spendCat, addMonths(thisMonth, -1), 12).map(m => m.cents)) : null
  const due = darfs.rows.filter(r => r.status === 'a_vencer' || r.status === 'em_aberto' || r.status === 'pago_a_menor')
  const incomplete = darfs.rows.filter(r => r.incomplete)
  const names = (gs: { name: string; netCents: number }[]) => gs.slice(0, 2).map(g => `${g.name} ${brl(g.netCents)}`).join(' · ')
  const top = topPositions(p, 5)

  return (
    <>
      {header}
      <HeroCard label="Seu patrimônio investido" value={brl(p.totalValueCents)}
        side={<div className="w-full shrink-0 sm:w-48">
          <Sparkline values={valor12} color="var(--primary)" />
          <div className="flex justify-between text-2xs text-muted-foreground"><span>{monLabel(months[0])}</span><span>{monLabel(thisMonth)}</span></div>
          <div className="text-2xs text-muted-foreground">{hist ? 'bolsa, renda fixa e exterior' : 'quanto você investiu'}</div>
        </div>}>
        Você investiu <b className="text-foreground">{brl(investidoCents)}</b> até hoje{aportado12 !== 0 && <>, <b className={aportado12 > 0 ? 'text-pos' : 'text-destructive'}>{sign(aportado12, brl(Math.abs(aportado12)))}</b> nos últimos 12 meses</>}.
        {!simples && maior && <> A maior parte está em <b className="text-foreground">{maior.label}</b> ({Math.round(maior.pct * 100)}%).</>}
        {p.missingQuotes.length > 0 && <> <span className="text-s-duvida">{p.missingQuotes.length} sem cotação.</span></>}
      </HeroCard>
      <div className={cn('mt-4 grid auto-rows-fr grid-cols-2 items-stretch gap-4', !simples && 'lg:grid-cols-3')}>
        <KpiCard about={resultadoCents < 0 ? 'perda' : 'ganho'} icon={resultadoCents < 0 ? <TrendingDown /> : <TrendingUp />} label="Resultado" value={<span className={tone(resultadoCents)}>{sign(resultadoCents, brl(resultadoCents))}</span>}
          sub={`${investidoCents > 0 ? `${pct(resultadoCents / investidoCents)} · ` : ''}sem os proventos`} />
        <KpiCard about="proventos" icon={<HandCoins />} label="Proventos e juros" value={brl(recebidoCents)}
          sub={<>com eles, <b className={tone(comProventos)}>{sign(comProventos, brl(comProventos))}</b>{investidoCents > 0 && ` (${pct(comProventos / investidoCents)})`}</>} />
        {!simples && <KpiCard about="mercado" icon={<ChartNoAxesCombined />} className="col-span-2 lg:col-span-1" label={<span title="Ações, FIIs, ETFs e BDRs, com proventos e sem contar compras e vendas como ganho (Dietz modificado)">Bolsa em 12 meses</span>}
          value={last12?.carteira != null ? <span className={tone(last12.carteira - 100)}>{idxPct(last12.carteira)}</span> : histError ? '—' : '…'}
          sub={histError ? 'histórico indisponível agora' : !last12 ? 'baixando o histórico…' : [last12.cdi !== null && `CDI ${idxPct(last12.cdi)}`, last12.ibov != null && `Ibovespa ${idxPct(last12.ibov)}`].filter(Boolean).join(' · ') || 'sem índices agora'} />}
      </div>

      <Evolucao hist={hist} histError={histError} inicio={inicio} thisMonth={thisMonth} />

      {buckets.length > 0 && (
        <Card className="mt-4 gap-3 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Onde está</h2>
            <span className="text-xs text-muted-foreground">{simples ? 'resultado' : 'resultado · índice em 12 meses'}</span>
          </div>
          <StackedBar legend={false} segments={buckets.map(b => ({ label: b.label, value: b.valueCents, color: bucketColor(b.key) }))} />
          <div className="flex flex-col">
            {buckets.map(b => (
              <Button key={b.key} type="button" variant="ghost" onClick={() => onOpenCarteira(b.key)}
                className={cn('grid h-auto grid-cols-[1fr_auto_auto] items-center justify-start gap-x-4 gap-y-0 rounded-none border-b px-0 py-2.5 text-left font-normal whitespace-normal last:border-0 hover:bg-accent/40 dark:hover:bg-accent/40', simples ? 'sm:grid-cols-[1fr_3rem_8rem_5rem]' : 'sm:grid-cols-[1fr_3rem_8rem_5rem_9rem]')}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-xs" style={{ background: bucketColor(b.key) }} />
                  <span className="truncate">{b.label} <span className="text-xs text-muted-foreground">{b.note}</span></span>
                </span>
                <span className="hidden text-right text-muted-foreground tabular-nums sm:block">{Math.round(b.pct * 100)}%</span>
                <Money cents={b.valueCents} className="text-right font-medium" />
                <span className={cn('text-right tabular-nums', b.gainPct === null ? 'text-muted-foreground' : tone(b.gainPct))}>{b.gainPct === null ? '—' : `${b.usdGain ? 'US$ ' : ''}${pct(b.gainPct)}`}</span>
                {!simples && <span className="hidden truncate text-right text-xs text-muted-foreground sm:block">{bench(b.key) ?? (b.usdGain ? 'em dólar' : '')}</span>}
              </Button>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <Card className="h-full min-w-0 gap-1 p-4">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Em {monthName(thisMonth).toLowerCase()}</h2>
            <span className="text-xs text-muted-foreground">o que entrou e saiu</span>
          </div>
          {hasBank ? (
            <FlowRow label="Aportes" detail={names(inv.groups) || 'nenhum ainda'}
              badge={inv.goalCents ? (inv.realCents >= inv.goalCents ? <Badge className="bg-primary/15 text-primary">meta batida</Badge> : <Badge variant="outline">meta {brl(inv.goalCents)}</Badge>) : null}
              value={<Money cents={inv.realCents} className="text-sav" />} />
          ) : (
            <FlowRow label="Compras na bolsa" detail={buys.length ? [...new Set(buys.map(t => t.ticker))].slice(0, 3).join(', ') : 'nenhuma ainda'} value={<Money cents={buysCents} className="text-sav" />} />
          )}
          {inv.reservas.length > 0 && <FlowRow label="Caixinhas" detail={names(inv.reservas)} value={<Money cents={inv.reservaCents} className="text-sav" />} />}
          <FlowRow label="Proventos" onClick={() => onOpenProventos(thisMonth)}
            detail={[coverage && `pagam ${Math.round(coverage.pct * 100)}% do seu gasto`, `${brl(p.dividends12mCents + juros12m)} em 12 meses`, `desde o início ${brl(recebidoCents)}`].filter(Boolean).join(' · ')}
            value={<Money cents={provNow} sign="+" tone="pos" />} />
          {!simples && (due.length ? due.map(r => (
            <FlowRow key={r.month} label={`DARF de ${monthName(r.month).toLowerCase()}`} onClick={onOpenImposto}
              detail={r.dueDate ? `vence ${brDay(r.dueDate)} · código ${DARF_CODE}` : `código ${DARF_CODE}`}
              badge={<Badge variant="outline" className="border-s-duvida/40 text-s-duvida">{r.status === 'a_vencer' ? 'a pagar' : r.status === 'em_aberto' ? 'em aberto' : 'pago a menor'}</Badge>}
              value={<Money cents={r.status === 'pago_a_menor' ? r.complementCents : r.darfCents} />} />
          )) : <FlowRow label="DARF" detail="nenhum a vencer ou em aberto" value={<span className="text-muted-foreground">—</span>} onClick={onOpenImposto} />)}
          {!simples && incomplete.length > 0 && (
            <p className="pt-2 text-xs text-muted-foreground">
              Imposto incompleto em {incomplete.map(r => monLabel(r.month)).join(', ')}: faltam notas antes destas datas.{' '}
              <Button variant="link" size="xs" className="h-auto p-0 text-xs" onClick={onOpenNotas}>Notas › Operação sem nota</Button>
            </p>
          )}
        </Card>

        <Card className="h-full min-w-0 gap-1 p-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Maiores posições</h2>
            <Button variant="ghost" size="xs" onClick={() => onOpenCarteira()}>Carteira<ChevronRight /></Button>
          </div>
          {top.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma posição com valor ainda.</p> : top.map(t => (
            <Button key={`${t.manual}-${t.name}`} type="button" variant="ghost" onClick={() => onOpenCarteira(t.clsKey)}
              className="flex h-auto w-full justify-start gap-3 rounded-none border-b px-0 py-2.5 text-left font-normal whitespace-normal last:border-0 hover:bg-accent/40 dark:hover:bg-accent/40">
              <span className="min-w-0 flex-1 truncate">{t.name} <span className="ml-1 text-xs text-muted-foreground">{t.manual ? t.cls : classLabel(t.cls)}</span></span>
              <span className={cn('text-xs tabular-nums', t.varPct === null ? 'text-muted-foreground' : tone(t.varPct))}>{t.varPct === null ? (t.manual ? 'à mão' : '—') : pct(t.varPct)}</span>
              <Money cents={t.valueCents} className="w-28 text-right font-medium" />
            </Button>
          ))}
        </Card>
      </div>

      <PrimeiroMilhao patrimonioCents={p.totalValueCents} aportes={pocketLine} />
    </>
  )
}
