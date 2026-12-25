import { useMemo, useState } from 'react'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { valueByMonth } from '../../domain/evolucao'
import { addMonths } from '../../domain/money'
import { cdiIndex, closeIndex, portfolioIndex } from '../../domain/rentabilidade'
import { monthName } from '../../domain/text'
import type { Month } from '../../domain/types'
import { useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { useViewMode } from '../../ui/mode'
import { pct, sign } from '../carteira/fmt'
import { Barras } from './Barras'
import { aportesPorMes, comprasExterior, pontosDoPeriodo, porAno, serieAportes, type Periodo } from './build'
import { Legenda, Linhas } from './Linhas'
import type { Hist } from './Rentabilidade'

const PERIODOS: [Periodo, string][] = [['3m', '3 meses'], ['12m', '12 meses'], ['5a', '5 anos'], ['inicio', 'Desde o início']]
const mesAno = (m: Month) => `${monthName(m).slice(0, 3).toLowerCase()}/${m.slice(2, 4)}`
const idxPct = (v: number | null | undefined) => (v == null ? 'sem dado' : pct((v - 100) / 100))
// até 5 rótulos no eixo, do primeiro ao último ponto
const ticksDe = (n: number) => [...new Set([0, 1, 2, 3, 4].map(i => Math.round((i * (n - 1)) / 4)))]

/** Como o patrimônio cresceu, o que foi investido e a rentabilidade, no período escolhido. */
export function Evolucao({ hist, histError, inicio, thisMonth }: { hist: Hist | null; histError: string | null; inicio: Month | null; thisMonth: Month }) {
  const { data, derived: { portfolio } } = useData()
  const { brl, short } = useHideValues()
  const simples = useViewMode() === 'simples'
  const [periodo, setPeriodo] = useState<Periodo>('12m')
  const { n, doInicio } = pontosDoPeriodo(periodo, inicio, thisMonth)

  // cada ponto refaz as posições do mês: só recalcula quando muda o dado ou o período
  const s = useMemo(() => {
    const months = Array.from({ length: n }, (_, i) => addMonths(thisMonth, i - n + 1))
    const trades = data.trades.filter(t => t.assetType !== 'ETF RF')
    const { exterior, semDataCents } = comprasExterior(portfolio)
    const serie = serieAportes({ ...data, exterior }, thisMonth, n), { total } = serie
    const aportes = aportesPorMes(serie, months, doInicio)
    return {
      months, semDataCents, temExterior: exterior.length > 0, bolso: total,
      valor: hist && valueByMonth(trades, data.events, hist.closes, months).map((c, i) => c + serie.rf[i] + serie.exterior[i]),
      carteira: hist && portfolioIndex(trades, data.events, data.dividends, hist.closes, months),
      cdi: hist && cdiIndex(hist.cdi, months),
      ibov: hist?.ibov.size ? closeIndex(hist.ibov, months) : null,
      aportes, barras: n > 24 ? porAno(aportes) : aportes.map(c => ({ ...c, label: mesAno(c.label) })),
    }
  }, [data, portfolio, hist, thisMonth, n, doInicio])

  const labels = s.months.map(mesAno), ticks = ticksDe(n)
  const linha = s.valor ?? s.bolso
  const cresceu = linha[n - 1] - linha[0], doBolso = s.bolso[n - 1] - s.bolso[0]
  const aportado = s.aportes.reduce((t, c) => t + c.bolsa + c.rf + c.exterior, 0)
  const valorSeries = [
    ...(s.valor ? [{ label: 'valor', values: s.valor, color: 'var(--primary)', area: true }] : []),
    { label: 'o que saiu do bolso', values: s.bolso, color: 'var(--muted-foreground)', dashed: true },
  ]
  const rentSeries = s.carteira && s.cdi ? [
    { label: 'bolsa', values: s.carteira, color: 'var(--primary)' },
    { label: 'CDI', values: s.cdi, color: 'var(--chart-2)' },
    ...(s.ibov ? [{ label: 'Ibovespa', values: s.ibov, color: 'var(--muted-foreground)', dashed: true }] : []),
  ] : []
  const aportesSeries = [
    { label: 'bolsa', values: s.barras.map(b => b.bolsa), color: 'var(--primary)' },
    { label: 'renda fixa', values: s.barras.map(b => b.rf), color: 'var(--chart-2)' },
    ...(s.temExterior ? [{ label: 'exterior', values: s.barras.map(b => b.exterior), color: 'var(--s-duvida)' }] : []),
  ]
  const altura = 'h-56 sm:h-64'

  return (
    <Card className="mt-4 gap-3 p-4">
      {/* key: ao trocar para o simples volta para Valor, porque a rentabilidade não existe nele */}
      <Tabs key={simples ? 's' : 'a'} defaultValue="valor" className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Evolução</h2>
          <TabsList><TabsTrigger value="valor">Valor</TabsTrigger><TabsTrigger value="aportes">Aportes</TabsTrigger>{!simples && <TabsTrigger value="rent">Rentabilidade × CDI</TabsTrigger>}</TabsList>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" aria-label="Período" value={periodo} onValueChange={v => v && setPeriodo(v as Periodo)}>
          {PERIODOS.map(([k, l]) => <ToggleGroupItem key={k} value={k} aria-label={l}>{k === 'inicio' ? <><span className="sm:hidden">Início</span><span className="hidden sm:inline">{l}</span></> : l}</ToggleGroupItem>)}
        </ToggleGroup>
        <TabsContent value="valor" className="flex flex-col gap-2">
          <p className="text-sm">
            {doInicio ? <>Desde {labels[0]}, saíram do seu bolso {brl(s.bolso[n - 1])}{s.valor && <> e hoje isso vale <b>{brl(linha[n - 1])}</b></>}.</> : <>
              {s.valor && <>De {brl(linha[0])} em {labels[0]} para {brl(linha[n - 1])} hoje: <b>{sign(cresceu, brl(Math.abs(cresceu)))}</b>. </>}
              <span className="text-muted-foreground">Do seu bolso, no período: {sign(doBolso, brl(Math.abs(doBolso)))}.</span>
            </>}
          </p>
          <Linhas className={altura} series={valorSeries} labels={labels} ticks={ticks} format={brl} tickFormat={short}
            ariaLabel={`Hoje: ${s.valor ? `valor ${brl(linha[n - 1])}; ` : ''}o que saiu do bolso ${brl(s.bolso[n - 1])}`} />
          <Legenda series={valorSeries} />
          <p className="text-xs text-muted-foreground">
            {simples ? 'Só bolsa, renda fixa e exterior com data de compra (os dois pelo valor aplicado). Previdência, cripto e dólar não têm histórico e entram só no Patrimônio.'
              : 'Bolsa (ações, FIIs, ETFs e BDRs) pelos fechamentos do mês, mais a renda fixa e o exterior com data de compra, pelo valor aplicado. Previdência, cripto e dólar não têm histórico no yield e só entram no patrimônio de hoje.'}
            {!hist && !histError && ' Baixando os fechamentos…'}{histError && ` Sem os fechamentos agora (${histError}): só a linha do que saiu do bolso.`}
          </p>
        </TabsContent>
        <TabsContent value="aportes" className="flex flex-col gap-2">
          <p className="text-sm">
            {aportado < 0 ? <>Você retirou <b>{brl(-aportado)}</b> a mais do que colocou no período.</>
              : <>Você colocou <b>{brl(aportado)}</b> do seu bolso no período, <span className="text-muted-foreground">já sem as retiradas. Média de {brl(Math.round(aportado / s.aportes.length))} por mês.</span></>}
          </p>
          <Barras className={altura} series={aportesSeries} labels={s.barras.map(b => b.label)} format={brl} tickFormat={short}
            ariaLabel={`Aportes por ${n > 24 ? 'ano' : 'mês'}: ${s.barras.map(b => `${b.label} ${brl(b.bolsa + b.rf + b.exterior)}`).join('; ')}`} />
          <Legenda series={aportesSeries} />
          <p className="text-xs text-muted-foreground">Cada barra é o total {n > 24 ? 'do ano' : 'do mês'}: compras e aplicações menos vendas e resgates (pelo custo){data.proventos === 'reinvisto' && ', sem os proventos reinvestidos'}. Abaixo de zero, saiu mais do que entrou.{s.temExterior && ' Exterior pelo dólar de hoje.'}</p>
          {s.semDataCents > 0 && <p className="text-xs text-muted-foreground">Faltam {brl(s.semDataCents)} do exterior sem data de compra. Para entrar aqui, edite o ativo na Carteira e informe a data.</p>}
        </TabsContent>
        {!simples && <TabsContent value="rent" className="flex flex-col gap-2">
          {histError ? <p className="text-sm text-muted-foreground">Não foi possível baixar o histórico: {histError}</p>
            : !hist ? <p className="text-sm text-muted-foreground">Baixando o histórico de preços, do Ibovespa e do CDI…</p> : <>
              <Linhas className={altura} series={rentSeries} labels={labels} ticks={ticks} format={v => idxPct(v)}
                ariaLabel={`Rentabilidade no período: ${rentSeries.map(r => `${r.label} ${idxPct([...r.values].reverse().find(v => v !== null))}`).join('; ')}`} />
              <Legenda series={rentSeries} />
              <p className="text-xs text-muted-foreground">
                Ações, FIIs, ETFs e BDRs, com proventos e sem contar compras e vendas como ganho (Dietz modificado), sobre fechamentos mensais do Yahoo. CDI do Banco Central.
                {!hist.ibov.size && ' Ibovespa indisponível agora: o Yahoo não respondeu.'}
                {hist.missing.length > 0 && ` Sem histórico para ${hist.missing.join(', ')}: entram pelo preço médio.`}
              </p>
            </>}
        </TabsContent>}
      </Tabs>
    </Card>
  )
}
