import { ChevronRight } from 'lucide-react'
import { Area, AreaChart, ReferenceDot, XAxis, YAxis } from 'recharts'
import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ChartContainer } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { planKindOf } from '../domain/categoriaPlano'
import { monthTotals, NO_FILTER } from '../domain/gastos'
import { addMonths, formatBRL, monthOf } from '../domain/money'
import { guardadoPorMes } from '../domain/planoAuto'
import type { Cents } from '../domain/types'
import { todayISO, useData } from '../state/DataProvider'
import { categoryLook } from '../ui/CategoryIcon'
import { SemDados, temSerie } from '../ui/charts'
import { biggestChanges } from './categorias/build'
import { txnName, comparePreviousMonth, cutToDay, spentByMonth, topSpending } from './lancamentos/build'
import { useCats } from './lancamentos/cats'
import { GastosHeader, GastosVazio } from './lancamentos/GastosHeader'
import type { SectionId } from './configuracoes/secoes'
import { monthName } from '../domain/text'
import { useViewMode } from '../ui/mode'

const WHERE_SHOWN = 7

/** Linha dos últimos meses, com o ponto do mês escolhido. */
function Sparkline({ values, at }: { values: Cents[]; at: number }) {
  if (!temSerie(values)) return <SemDados className="h-11" />
  const data = values.map((v, i) => ({ i, v }))
  return (
    <ChartContainer config={{}} className="aspect-auto h-11 w-full" aria-hidden>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} accessibilityLayer={false}>
        <XAxis dataKey="i" type="number" domain={['dataMin', 'dataMax']} hide />
        <YAxis domain={['dataMin', 'dataMax']} hide />
        <Area dataKey="v" type="linear" stroke="var(--muted-foreground)" strokeWidth={1.5} fill="var(--muted-foreground)" fillOpacity={0.1} isAnimationActive={false} />
        {data[at] && <ReferenceDot x={at} y={data[at].v} r={3.5} fill="var(--primary)" stroke="none" />}
      </AreaChart>
    </ChartContainer>
  )
}

export function ResumoGastos({ onOpenLancamentos, onOpenSettings }: { onOpenLancamentos(): void; onOpenAssinaturas(): void; onOpenSettings(at?: SectionId): void }) {
  const { gastos, orcamento } = useData()
  const { data, month, setFilter } = gastos
  const { byId, spendCat, label } = useCats()
  const simples = useViewMode() === 'simples'
  if (!data.txns.length) return <><GastosHeader title="Resumo de gastos" /><GastosVazio onOpenSettings={onOpenSettings} /></>

  const today = todayISO()
  const thisMonth = monthOf(today)
  const isCurrent = month === thisMonth
  const prev = addMonths(month, -1)
  const [cur, prevName] = [monthName(month).toLowerCase(), monthName(prev).toLowerCase()]
  const totals = monthTotals(data.txns, data.accounts, spendCat, month)
  const cmp = comparePreviousMonth(data.txns, spendCat, month, today)
  const diff = cmp.currentCents - cmp.previousSameDayCents
  // No mês atual compara com o anterior até o mesmo dia; senão um mês pela metade pareceria sempre mais barato.
  const prevTxns = isCurrent ? cutToDay(data.txns, prev, cmp.day) : data.txns
  const spendMap = (txns: typeof data.txns, m: string) => new Map(monthTotals(txns, data.accounts, spendCat, m).byCategory.flatMap(b => (b.category ? [[b.category.id, b.cents] as const] : [])))
  const changes = biggestChanges(spendMap(data.txns, month), spendMap(prevTxns, prev), 5)
  const [up, down] = [changes.filter(c => c.deltaCents > 0), changes.filter(c => c.deltaCents < 0)]
  const cause = diff > 0 ? up[0] : down[0]
  // A janela fica nos 6 meses até hoje; só anda para trás quando o mês escolhido sai dela.
  const months = spentByMonth(data.txns, spendCat, month < addMonths(thisMonth, -5) ? addMonths(month, 5) : thisMonth, 6)
  const avg = Math.round(months.reduce((s, m) => s + m.cents, 0) / months.length)
  const top = topSpending(data.txns, spendCat, month, 5)
  const open = (f: Partial<typeof NO_FILTER>) => { setFilter({ ...NO_FILTER, ...f }); onOpenLancamentos() }

  // "Pra onde foi": por categoria de cima (a sub soma na dela)
  const where = new Map<string, { label: string; value: number; color: string }>()
  for (const b of totals.byCategory) {
    const c = b.category ? byId.get(b.category.id) : undefined
    const topCat = c?.parentId ? byId.get(c.parentId) ?? c : c
    const key = topCat?.id ?? 'sem'
    const item = where.get(key) ?? { label: topCat?.name ?? 'Sem categoria', value: 0, color: categoryLook(topCat ?? null).color }
    item.value += b.cents
    where.set(key, item)
  }
  const sorted = [...where.values()].sort((a, b) => b.value - a.value)
  const rest = sorted.slice(WHERE_SHOWN).reduce((s, x) => s + x.value, 0)
  const segments = [...sorted.slice(0, WHERE_SHOWN), ...(rest ? [{ label: `Outras (${sorted.length - WHERE_SHOWN})`, value: rest, color: 'var(--muted-foreground)' }] : [])]

  // o mesmo número do card Guardado do Início: não é gasto, mas saiu da conta no mês
  const guardado = [...guardadoPorMes(data.txns, gastos.categorize, c => planKindOf(c, byId) === 'guardado', new Set(orcamento.data.reservas))]
    .map(([id, porMes]) => ({ id, cents: porMes.get(month) ?? 0 })).filter(g => g.cents !== 0).sort((a, b) => b.cents - a.cents)

  const changeCard = (title: string, list: typeof changes, tone: 'up' | 'down') => (
    <Card className="h-full min-w-0 gap-1 p-4">
      <div className="mb-1 flex items-baseline justify-between"><h2 className="text-sm font-semibold">{title}</h2><span className="text-xs text-muted-foreground">vs {prevName}</span></div>
      {list.length === 0 ? <p className="py-2 text-xs text-muted-foreground">Nada {tone === 'up' ? 'subiu' : 'caiu'} mais de R$ 10.</p> : (
        <div className="divide-y">
          {list.map(ch => {
            const c = byId.get(ch.id)
            const parent = c?.parentId ? byId.get(c.parentId) : undefined
            return (
              <Button key={ch.id} variant="ghost" className="h-auto w-full justify-between gap-2 rounded-none px-0 py-2 font-normal hover:bg-transparent hover:underline" onClick={() => open({ categoryId: ch.id })}>
                <span className="min-w-0 truncate text-left text-sm">{c?.name ?? ch.id}{parent && <span className="ml-2 text-xs text-muted-foreground">{parent.name}</span>}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge variant="outline" className={cn('border-transparent text-2xs', tone === 'up' ? 'bg-destructive/15 text-destructive' : 'bg-pos/15 text-pos')}>
                    {ch.pct === null ? 'novo' : `${ch.pct > 0 ? '+' : '−'}${Math.round(Math.abs(ch.pct) * 100)}%`}
                  </Badge>
                  <Money cents={ch.deltaCents} sign={tone === 'up' ? '+' : '−'} tone={tone === 'up' ? 'destructive' : 'pos'} className="text-sm" />
                </span>
              </Button>
            )
          })}
        </div>
      )}
    </Card>
  )

  return (
    <>
      <GastosHeader title="Resumo de gastos" subtitle={isCurrent ? `resumo de gastos · até o dia ${cmp.day}` : 'resumo de gastos · mês fechado'} />
      <div className="flex flex-col gap-4">
        <Card className="flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">Em {cur} você gastou</p>
            <Money cents={totals.spentCents} className="mt-1 block text-3xl font-bold tracking-tight sm:text-4xl" />
            <p className="mt-2 text-xs text-muted-foreground">
              {diff === 0 ? `Igual a ${prevName} até o mesmo dia.` : <>
                <b className={diff > 0 ? 'text-destructive' : 'text-pos'}>{formatBRL(Math.abs(diff))} a {diff > 0 ? 'mais' : 'menos'}</b> que {prevName} {isCurrent ? 'até o mesmo dia' : 'inteiro'}
                {!simples && cmp.previousSameDayCents > 0 && ` (${diff > 0 ? '+' : '−'}${Math.round((Math.abs(diff) / cmp.previousSameDayCents) * 100)}%)`}.
                {!simples && cause && <> {diff > 0 ? 'A maior parte veio de' : 'A maior queda foi em'} <b className="text-foreground">{label(byId.get(cause.id) ?? null)}</b>.</>}
              </>}
            </p>
          </div>
          {!simples && <div className="w-full shrink-0 sm:w-48">
            <Sparkline values={months.map(m => m.cents)} at={months.findIndex(m => m.month === month)} />
            <div className="flex justify-between text-2xs text-muted-foreground"><span>{monthName(months[0].month).slice(0, 3).toLowerCase()}</span><span>{monthName(months[5].month).slice(0, 3).toLowerCase()}</span></div>
            <div className="text-2xs text-muted-foreground">média {formatBRL(avg)}</div>
          </div>}
        </Card>

        {guardado.length > 0 && <Card className="gap-1 p-4">
          <div className="flex items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">Investido e guardado</h2><Money cents={guardado.reduce((s, g) => s + g.cents, 0)} tone="sav" className="text-sm font-semibold" /></div>
          <p className="text-xs text-muted-foreground">Já descontados os resgates. Não entra no gasto, porque o dinheiro continua seu.</p>
          <div className="divide-y">
            {guardado.map(g => (
              <Button key={g.id} variant="ghost" className="h-auto w-full justify-between gap-2 rounded-none px-0 py-2 font-normal hover:bg-transparent hover:underline" onClick={() => open({ categoryId: g.id })}>
                <span className="min-w-0 truncate text-left text-sm">{label(byId.get(g.id) ?? null)}</span>
                <Money cents={g.cents} className="text-sm" />
              </Button>
            ))}
          </div>
        </Card>}

        {!simples && <div className="grid items-stretch gap-4 md:grid-cols-2">
          {changeCard('Subiu', up, 'up')}
          {changeCard('Caiu', down, 'down')}
        </div>}

        <Card className="gap-3 p-4">
          <div className="flex items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">Pra onde foi o dinheiro</h2><span className="text-xs text-muted-foreground max-sm:hidden">por categoria</span></div>
          {segments.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum gasto neste mês.</p> : <StackedBar segments={segments} format={v => <Money cents={v} />} />}
        </Card>

        <Card className="gap-1 p-4">
          <div className="mb-1 flex items-center justify-between"><h2 className="text-sm font-semibold">Maiores gastos do mês</h2>
            <Button variant="ghost" size="sm" className="text-xs" onClick={() => open({})}>Ver lançamentos<ChevronRight aria-hidden /></Button></div>
          {top.length === 0 ? <p className="text-xs text-muted-foreground">Nenhum gasto neste mês.</p> : (
            <div className="divide-y">
              {top.map(t => {
                const c = spendCat(t)
                return (
                  <Button key={t.id} variant="ghost" className="h-auto w-full justify-between gap-3 rounded-none px-0 py-2 font-normal hover:bg-transparent hover:underline" onClick={() => open({ search: t.description })}>
                    <span className="min-w-0 truncate text-left text-sm" title={t.description}>{gastos.alias(t.description) ?? txnName(t.description)}
                      <span className="ml-2 text-xs text-muted-foreground">{label(c ? byId.get(c.id) ?? c : null)} · dia {t.date.slice(8, 10)}{t.pending ? ' · pendente' : ''}</span></span>
                    <Money cents={-t.amountCents} className="text-sm font-semibold" />
                  </Button>
                )
              })}
            </div>
          )}
        </Card>
        {!simples && <p className="text-xs text-muted-foreground">Pagamento de fatura, transferências, investimentos e o que vai para Guardado não entram no gasto.</p>}
      </div>
    </>
  )
}
