import { ChevronRight } from 'lucide-react'
import { HeroCard } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { Sparkline } from '@/components/Sparkline'
import { StackedBar } from '@/components/StackedBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { planKindOf } from '../domain/categoriaPlano'
import { monthTotals, NO_FILTER } from '../domain/gastos'
import { addMonths, formatBRL, monthOf } from '../domain/money'
import { guardadoPorMes } from '../domain/planoAuto'
import { todayISO, useData } from '../state/DataProvider'
import { compareCategories } from './categorias/build'
import { txnName, comparePreviousMonth, cutToDay, spentByMonth, topSpending } from './lancamentos/build'
import { useCats } from './lancamentos/cats'
import { GastosHeader, GastosVazio } from './lancamentos/GastosHeader'
import { Mapa } from './resumoGastos/Mapa'
import { PorCategoria } from './resumoGastos/PorCategoria'
import type { SectionId } from './configuracoes/secoes'
import { monthName } from '../domain/text'
import { useViewMode } from '../ui/mode'

export function ResumoGastos({ onOpenLancamentos, onOpenSettings }: { onOpenLancamentos(): void; onOpenAssinaturas(): void; onOpenSettings(at?: SectionId): void }) {
  const { gastos, orcamento } = useData()
  const { data, month, setMonth, setFilter } = gastos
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
  // por categoria de cima (a sub soma na dela)
  const spentBy = (txns: typeof data.txns, m: string) => {
    const by = new Map<string, number>()
    for (const b of monthTotals(txns, data.accounts, spendCat, m).byCategory) {
      const c = b.category ? byId.get(b.category.id) : undefined, id = c?.parentId && byId.has(c.parentId) ? c.parentId : c?.id ?? 'sem'
      by.set(id, (by.get(id) ?? 0) + b.cents)
    }
    return by
  }
  const rows = compareCategories(spentBy(data.txns, month), spentBy(prevTxns, prev))
  const cause = rows.filter(c => !c.same && Math.sign(c.deltaCents) === Math.sign(diff)).sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents))[0]
  // A janela fica nos 6 meses até hoje; só anda para trás quando o mês escolhido sai dela.
  const months = spentByMonth(data.txns, spendCat, month < addMonths(thisMonth, -5) ? addMonths(month, 5) : thisMonth, 6)
  const avg = Math.round(months.reduce((s, m) => s + m.cents, 0) / months.length)
  const top = topSpending(data.txns, spendCat, month, 5)
  const open = (f: Partial<typeof NO_FILTER>) => { setFilter({ ...NO_FILTER, ...f }); onOpenLancamentos() }

  // o mesmo número do card Guardado do Início: não é gasto, mas saiu da conta no mês
  const guardado = [...guardadoPorMes(data.txns, gastos.categorize, c => planKindOf(c, byId) === 'guardado', new Set(orcamento.data.reservas)).values()].reduce((s, porMes) => s + (porMes.get(month) ?? 0), 0)
  const kept = Math.round((guardado / (guardado + totals.spentCents)) * 100)

  return (
    <>
      <GastosHeader title="Resumo de gastos" subtitle={isCurrent ? `resumo de gastos · até o dia ${cmp.day}` : 'resumo de gastos · mês fechado'} />
      <div className="flex flex-col gap-4">
        <HeroCard label={`Em ${cur} você gastou`} value={<Money cents={totals.spentCents} />} side={guardado > 0
          ? <div className="flex w-full shrink-0 flex-col gap-2 text-xs sm:w-80">
            <p className="text-muted-foreground">De tudo que saiu da conta, <b className="text-foreground">{kept}% continua seu</b></p>
            <StackedBar legend={false} segments={[{ label: 'Gastou', value: totals.spentCents, color: 'var(--muted-foreground)' }, { label: 'Investiu e guardou', value: guardado, color: 'var(--sav)' }]} />
            <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-muted-foreground" aria-hidden />Gastou<span className="ml-auto text-muted-foreground">{100 - kept}%</span><Money cents={totals.spentCents} /></div>
            <div className="flex items-center gap-2" title="Já descontados os resgates"><span className="size-2 rounded-full bg-sav" aria-hidden />Investiu e guardou<span className="ml-auto text-muted-foreground">{kept}%</span><Money cents={guardado} /></div>
          </div>
          : !simples && <div className="w-full shrink-0 sm:w-48">
            <Sparkline values={months.map(m => m.cents)} at={months.findIndex(m => m.month === month)} />
            <div className="flex justify-between text-2xs text-muted-foreground"><span>{monthName(months[0].month).slice(0, 3).toLowerCase()}</span><span>{monthName(months[5].month).slice(0, 3).toLowerCase()}</span></div>
            <div className="text-2xs text-muted-foreground">média {formatBRL(avg)}</div>
          </div>}>
              {diff === 0 ? `Igual a ${prevName} até o mesmo dia.` : <>
                <b className={diff > 0 ? 'text-destructive' : 'text-pos'}>{formatBRL(Math.abs(diff))} a {diff > 0 ? 'mais' : 'menos'}</b> que {prevName} {isCurrent ? 'até o mesmo dia' : 'inteiro'}
                {!simples && cmp.previousSameDayCents > 0 && ` (${diff > 0 ? '+' : '−'}${Math.round((Math.abs(diff) / cmp.previousSameDayCents) * 100)}%)`}.
                {!simples && cause && <> {diff > 0 ? 'A maior parte veio de' : 'A maior queda foi em'} <b className="text-foreground">{label(byId.get(cause.id) ?? null)}</b>.</>}
              </>}
        </HeroCard>

        <PorCategoria rows={rows} byId={byId} month={month} simples={simples} history={months.map(m => ({ month: m.month, by: spentBy(data.txns, m.month) }))}
          prevLabel={isCurrent ? `${prevName} até o dia ${cmp.day}` : prevName} onOpen={id => open({ categoryId: id })} onMonth={setMonth} />
        {!simples && <Mapa rows={rows} byId={byId} prevName={prevName} onOpen={id => open({ categoryId: id })} />}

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
