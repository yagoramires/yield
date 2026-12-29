import { useMemo, useState, type ReactNode } from 'react'
import { Carregando } from '@/components/Carregando'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { valueByMonth } from '../../domain/evolucao'
import { addMonths } from '../../domain/money'
import { cdiIndex, closeIndex, indiceDeFluxos, portfolioIndex } from '../../domain/rentabilidade'
import { monthName } from '../../domain/text'
import type { AssetType, Month } from '../../domain/types'
import { todayISO, useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { useViewMode } from '../../ui/mode'
import { pct, sign } from '../carteira/fmt'
import { Barras } from './Barras'
import { aportesPorMes, comprasExterior, distribuirGanho, investidoEResultado, pontosDoPeriodo, porAno, recebidoByMonth, serieAportes, soDoTipo, valorPorMes, type Periodo } from './build'
import { Legenda, Linhas } from './Linhas'
import type { Hist } from './Rentabilidade'

const PERIODOS: [Periodo, string][] = [['3m', '3 meses'], ['12m', '12 meses'], ['5a', '5 anos'], ['inicio', 'Desde o início']]
const TIPOS: [AssetType, string][] = [['Ação', 'Ações'], ['FII', 'FIIs'], ['ETF', 'ETFs'], ['BDR', 'BDRs']]
// nome da linha da pessoa na legenda, na frase e no balão: diz que é dela, ao lado do CDI e dos índices
const MINHA: Record<string, string> = { tudo: 'Sua carteira', bolsa: 'Sua bolsa', Ação: 'Suas ações', FII: 'Seus FIIs', ETF: 'Seus ETFs', BDR: 'Seus BDRs' }
// alturas (%) das colunas do skeleton
const COLUNAS = [34, 42, 38, 50, 46, 58, 54, 66, 62, 76, 72, 88]
const mesAno = (m: Month) => `${monthName(m).slice(0, 3).toLowerCase()}/${m.slice(2, 4)}`
const idxPct = (v: number | null | undefined) => (v == null ? 'sem dado' : pct((v - 100) / 100))
// até 5 rótulos no eixo, do primeiro ao último ponto
const ticksDe = (n: number) => [...new Set([0, 1, 2, 3, 4].map(i => Math.round((i * (n - 1)) / 4)))]

/** Como o patrimônio cresceu, o que foi investido e a rentabilidade, no período escolhido: solto na página, com o total (`topo`) em cima. */
export function Evolucao({ topo, cotacoes, hist, histError, inicio, thisMonth }: { topo: ReactNode; cotacoes: string; hist: Hist | null; histError: string | null; inicio: Month | null; thisMonth: Month }) {
  const { data, derived: { portfolio } } = useData()
  const { brl, short } = useHideValues()
  const simples = useViewMode() === 'simples'
  const [periodo, setPeriodo] = useState<Periodo>('12m')
  const [quais, setQuais] = useState<'tudo' | 'bolsa' | AssetType>('tudo')
  const { n, doInicio } = pontosDoPeriodo(periodo, inicio, thisMonth)

  // cada ponto refaz as posições do mês: só recalcula quando muda o dado ou o período
  const s = useMemo(() => {
    const months = Array.from({ length: n }, (_, i) => addMonths(thisMonth, i - n + 1))
    const trades = data.trades.filter(t => t.assetType !== 'ETF RF')
    const { exterior, semDataCents } = comprasExterior(portfolio)
    const serie = serieAportes({ ...data, exterior }, thisMonth, n), { total } = serie
    const aportes = aportesPorMes(serie, months, doInicio)
    const valor = hist && valorPorMes(serie, valueByMonth(trades, data.events, hist.closes, months))
    // o gráfico do resultado fecha com o card: o rendimento da renda fixa e do exterior entra aos poucos desde a primeira compra
    const todos = Math.max(n, pontosDoPeriodo('inicio', inicio, thisMonth).n), longa = todos === n ? serie : serieAportes({ ...data, exterior }, thisMonth, todos)
    const semHistorico = valor && distribuirGanho(investidoEResultado(portfolio, data, thisMonth).resultadoCents - (valor[n - 1] - total[n - 1]), longa.rfAplicado.map((c, i) => c + longa.exterior[i])).slice(-n)
    const resultado = valor && semHistorico && valor.map((v, i) => v - total[i] + semHistorico[i])
    const recebido = recebidoByMonth(data.dividends, data.rfMoves, todayISO(), n)
    return {
      valor, resultado, recebido, ganho: resultado && resultado.map((r, i) => r + recebido[i]),
      months, semDataCents, temExterior: exterior.length > 0, investido: total,
      tudo: valor && semHistorico && indiceDeFluxos(valor.map((v, i) => v + semHistorico[i]), total, recebido),
      aportes, barras: n > 24 ? porAno(aportes) : aportes.map(c => ({ ...c, label: mesAno(c.label) })),
    }
  }, [data, portfolio, hist, thisMonth, inicio, n, doInicio])

  const rent = useMemo(() => {
    if (!hist) return null
    const d = quais === 'tudo' || quais === 'bolsa' ? { ...data, trades: data.trades.filter(t => t.assetType !== 'ETF RF') } : soDoTipo(data, quais)
    const carteira = quais === 'tudo' ? s.tudo : portfolioIndex(d.trades, d.events, d.dividends, hist.closes, s.months)
    const k = carteira?.findIndex(v => v !== null) ?? -1
    // o gráfico e os índices partem do primeiro mês com posição (o tipo pode ter começado no meio do período)
    const months = s.months.slice(k)
    if (!carteira || k < 0 || months.length < 2) return null
    return {
      months, carteira: carteira.slice(k), cdi: hist.cdi.size ? cdiIndex(hist.cdi, months) : null,
      ibov: hist.ibov.size ? closeIndex(hist.ibov, months) : null, ifix: hist.ifix.size ? closeIndex(hist.ifix, months) : null,
    }
  }, [data, hist, quais, s])

  const labels = s.months.map(mesAno), ticks = ticksDe(n)
  const linha = s.valor ?? s.investido
  const cresceu = linha[n - 1] - linha[0], investidoNoPeriodo = s.investido[n - 1] - s.investido[0]
  const aportado = s.aportes.reduce((t, c) => t + c.bolsa + c.rf + c.exterior, 0)
  const valorSeries = [
    ...(s.valor ? [{ label: 'valor', values: s.valor, color: 'var(--primary)', area: true }] : []),
    { label: 'investido (compras menos vendas)', values: s.investido, color: 'var(--muted-foreground)', dashed: true },
  ]
  const resultadoSeries = s.ganho && s.resultado ? [
    { label: 'com proventos e juros', values: s.ganho, color: 'var(--primary)', area: true },
    { label: 'sem os proventos', values: s.resultado, color: 'var(--muted-foreground)', dashed: true },
  ] : []
  const comSinal = (c: number) => sign(c, brl(Math.abs(c)))
  const tipos = TIPOS.filter(([t]) => portfolio.rows.some(r => r.assetType === t))
  const opcoes: [typeof quais, string][] = [['tudo', 'Tudo'], ...(simples ? [] : [['bolsa', 'Bolsa'] as [typeof quais, string]]), ...tipos]
  const rentSeries = rent ? [
    { label: MINHA[quais] ?? 'Sua carteira', values: rent.carteira, color: 'var(--primary)' },
    ...(rent.cdi ? [{ label: 'CDI', values: rent.cdi, color: 'var(--chart-2)' }] : []),
    ...(rent.ibov ? [{ label: 'Ibovespa', values: rent.ibov, color: 'var(--muted-foreground)', dashed: true }] : []),
    ...(rent.ifix ? [{ label: 'IFIX', values: rent.ifix, color: 'var(--s-duvida)', dashed: true }] : []),
  ].map(r => ({ ...r, fim: idxPct([...r.values].reverse().find(v => v !== null)) })) : []
  const aportesSeries = [
    { label: 'bolsa', values: s.barras.map(b => b.bolsa), color: 'var(--primary)' },
    { label: 'renda fixa', values: s.barras.map(b => b.rf), color: 'var(--chart-2)' },
    ...(s.temExterior ? [{ label: 'exterior', values: s.barras.map(b => b.exterior), color: 'var(--s-duvida)' }] : []),
  ]
  const altura = 'h-56 sm:h-77'
  const grafico = (frase: boolean) => (
    <Carregando label="Baixando o histórico de preços e dos índices…" className="flex flex-col gap-3">
      {frase && <Skeleton className="h-5 w-80" />}
      <div className={cn('flex items-end gap-2 sm:gap-4', altura)}>{COLUNAS.map((h, i) => <Skeleton key={i} className="flex-1 rounded-none" style={{ height: `${h}%` }} />)}</div>
      <div className="flex gap-4"><Skeleton className="h-4 w-20" /><Skeleton className="h-4 w-44" /></div>
    </Carregando>
  )

  return (
    <Tabs defaultValue="valor" className="gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        {topo}
        <div className="flex min-w-0 flex-col gap-2 max-sm:w-full sm:items-end">
          <TabsList aria-label="O que mostrar no gráfico" className="max-sm:w-full"><TabsTrigger value="valor" className="sm:px-3">Valor</TabsTrigger><TabsTrigger value="aportes" className="sm:px-3">Aportes</TabsTrigger><TabsTrigger value="resultado" className="sm:px-3">Resultado</TabsTrigger><TabsTrigger value="rent" aria-label="Rentabilidade" className="sm:px-3"><span className="hidden sm:inline">Rentabilidade</span><span className="sm:hidden">× CDI</span></TabsTrigger></TabsList>
          <ToggleGroup type="single" variant="outline" size="sm" aria-label="Período" value={periodo} onValueChange={v => v && setPeriodo(v as Periodo)} className="max-sm:w-full">
            {PERIODOS.map(([k, l]) => <ToggleGroupItem key={k} value={k} aria-label={l} className="max-sm:flex-1 max-sm:px-1">{k === 'inicio' ? <><span className="sm:hidden">Início</span><span className="hidden sm:inline">{l}</span></> : l}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
      </div>
      <TabsContent value="valor" className="flex flex-col gap-3">
        {!hist && !histError ? grafico(false) : <>
          <Linhas className={altura} series={valorSeries} labels={labels} ticks={ticks} format={brl} tickFormat={short}
            ariaLabel={`Hoje: ${s.valor ? `valor ${brl(linha[n - 1])}; ` : ''}investido ${brl(s.investido[n - 1])}`} />
          <Legenda series={valorSeries} />
        </>}
        <p className="text-xs text-muted-foreground">
          {doInicio ? <>Desde {labels[0]}, você investiu {brl(s.investido[n - 1])}{s.valor && <> e hoje isso vale <b>{brl(linha[n - 1])}</b></>}. </> : <>
            {s.valor && <>De {brl(linha[0])} em {labels[0]} para {brl(linha[n - 1])} hoje: <b className="text-foreground">{sign(cresceu, brl(Math.abs(cresceu)))}</b>. </>}
            Investido no período: {sign(investidoNoPeriodo, brl(Math.abs(investidoNoPeriodo)))}.{' '}
          </>}
          {simples ? 'Só bolsa, renda fixa e exterior com data de compra (os dois pelo valor aplicado). Previdência, cripto e dólar não têm histórico e entram só no Patrimônio.'
            : 'Bolsa (ações, FIIs, ETFs e BDRs) pelos fechamentos do mês, mais a renda fixa e o exterior com data de compra, pelo valor aplicado. Previdência, cripto e dólar não têm histórico no yield e só entram no patrimônio de hoje.'}
          {histError && ` Sem os fechamentos agora (${histError}): só a linha do investido.`} {cotacoes}
        </p>
      </TabsContent>
      <TabsContent value="aportes" className="flex flex-col gap-3">
        <p className="text-sm">
          {aportado < 0 ? <>Você vendeu <b>{brl(-aportado)}</b> a mais do que comprou no período.</>
            : <>Você investiu <b>{brl(aportado)}</b> no período, <span className="text-muted-foreground">já sem o que vendeu. Média de {brl(Math.round(aportado / s.aportes.length))} por mês.</span></>}
        </p>
        <Barras className={altura} series={aportesSeries} labels={s.barras.map(b => b.label)} format={brl} tickFormat={short}
          ariaLabel={`Aportes por ${n > 24 ? 'ano' : 'mês'}: ${s.barras.map(b => `${b.label} ${brl(b.bolsa + b.rf + b.exterior)}`).join('; ')}`} />
        <Legenda series={aportesSeries} />
        <p className="text-xs text-muted-foreground">Cada barra é o total {n > 24 ? 'do ano' : 'do mês'}: compras e aplicações menos vendas e resgates, pelo valor recebido. Abaixo de zero, você vendeu mais do que comprou.{s.temExterior && ' Exterior pelo dólar de hoje.'}</p>
        {s.semDataCents > 0 && <p className="text-xs text-muted-foreground">Faltam {brl(s.semDataCents)} do exterior sem data de compra. Para entrar aqui, edite o ativo na Carteira e informe a data.</p>}
      </TabsContent>
      <TabsContent value="resultado" className="flex flex-col gap-3">
        {histError ? <p className="text-sm text-muted-foreground">Não foi possível baixar o histórico: {histError}</p>
          : !s.ganho || !s.resultado ? grafico(true) : <>
            <p className="text-sm">
              Ganho total até hoje: <b>{comSinal(s.ganho[n - 1])}</b>. <span className="text-muted-foreground">São {comSinal(s.resultado[n - 1])} entre compras, vendas e valor de hoje, e {comSinal(s.recebido[n - 1])} de proventos e juros.{!doInicio && ` No período: ${comSinal(s.ganho[n - 1] - s.ganho[0])}.`}</span>
            </p>
            <Linhas className={altura} series={resultadoSeries} labels={labels} ticks={ticks} format={brl} tickFormat={short}
              ariaLabel={`Ganho total hoje: ${comSinal(s.ganho[n - 1])}; sem os proventos ${comSinal(s.resultado[n - 1])}`} />
            <Legenda series={resultadoSeries} />
            <p className="text-xs text-muted-foreground">Cada ponto é o ganho acumulado desde a primeira compra. A bolsa usa os fechamentos do mês; o rendimento da renda fixa e do exterior só é conhecido hoje, então nos meses anteriores é uma estimativa.</p>
          </>}
      </TabsContent>
      <TabsContent value="rent" className="flex flex-col gap-3">
        {tipos.length > 0 && <ToggleGroup type="single" variant="outline" size="sm" aria-label="Tipo de ativo" value={quais} onValueChange={v => v && setQuais(v as typeof quais)} className="max-w-full overflow-x-auto">
          {opcoes.map(([k, l]) => <ToggleGroupItem key={k} value={k}>{l}</ToggleGroupItem>)}
        </ToggleGroup>}
        {histError ? <p className="text-sm text-muted-foreground">Não foi possível baixar o histórico: {histError}</p>
          : !hist ? grafico(true)
          : !rent ? <p className="text-sm text-muted-foreground">Ainda não há dois meses de posição neste período.</p> : <>
            <p className="text-sm">{rent.months.length < n && <span className="text-muted-foreground">Desde {mesAno(rent.months[0])}: </span>}{rentSeries.map((r, i) => i === 0 ? <b key={r.label}>{r.label} {r.fim}</b> : <span key={r.label} className="text-muted-foreground"> · {r.label} {r.fim}</span>)}</p>
            <Linhas className={altura} series={rentSeries} labels={rent.months.map(mesAno)} ticks={ticksDe(rent.months.length)} format={v => idxPct(v)}
              ariaLabel={`Rentabilidade no período: ${rentSeries.map(r => `${r.label} ${r.fim}`).join('; ')}`} />
            <Legenda series={rentSeries} />
            <p className="text-xs text-muted-foreground">
              Com proventos e sem contar compras e vendas como ganho, sobre os fechamentos do mês. {quais === 'tudo' && 'Em Tudo, o rendimento da renda fixa e do exterior nos meses anteriores é uma estimativa. '}IFIX pelo ETF XFIX11, que segue o índice. CDI até o último mês fechado.
              {(!hist.ibov.size || !hist.ifix.size) && ` ${[!hist.ibov.size && 'Ibovespa', !hist.ifix.size && 'IFIX'].filter(Boolean).join(' e ')} indisponível agora: o Yahoo não respondeu.`}
              {hist.missing.length > 0 && ` Sem histórico para ${hist.missing.join(', ')}: entram pelo preço médio.`}
            </p>
          </>}
      </TabsContent>
    </Tabs>
  )
}
