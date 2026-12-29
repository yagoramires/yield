import { HeroCard, HeroLinhas } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { Sparkline } from '@/components/Sparkline'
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
import { PorCategoria } from './resumoGastos/PorCategoria'
import type { SectionId } from './configuracoes/secoes'
import { monthName } from '../domain/text'
import { CategoryIcon } from '../ui/CategoryIcon'
import { useViewMode } from '../ui/mode'

export function ResumoGastos({ onOpenLancamentos, onOpenSettings }: { onOpenLancamentos(): void; onOpenAssinaturas(): void; onOpenSettings(at?: SectionId): void }) {
  const { gastos, orcamento } = useData()
  const { data, month, setMonth, setFilter } = gastos
  const { byId, spendCat, label } = useCats()
  const simples = useViewMode() === 'simples'
  if (!data.txns.length) return <><GastosHeader title="Gastos" /><GastosVazio onOpenSettings={onOpenSettings} /></>

  const today = todayISO()
  const thisMonth = monthOf(today)
  const isCurrent = month === thisMonth
  const prev = addMonths(month, -1)
  const [cur, prevName] = [monthName(month).toLowerCase(), monthName(prev).toLowerCase()]
  const totals = monthTotals(data.txns, spendCat, month)
  const cmp = comparePreviousMonth(data.txns, spendCat, month, today)
  const diff = cmp.currentCents - cmp.previousSameDayCents
  // No mês atual compara com o anterior até o mesmo dia; senão um mês pela metade pareceria sempre mais barato.
  const prevTxns = isCurrent ? cutToDay(data.txns, prev, cmp.day) : data.txns
  // por categoria de cima (a sub soma na dela)
  const topId = (x: { id: string } | null) => { const c = x ? byId.get(x.id) : undefined; return c?.parentId && byId.has(c.parentId) ? c.parentId : c?.id ?? 'sem' }
  const spentBy = (txns: typeof data.txns, m: string) => {
    const by = new Map<string, number>()
    for (const b of monthTotals(txns, spendCat, m).byCategory) {
      const id = topId(b.category)
      by.set(id, (by.get(id) ?? 0) + b.cents)
    }
    return by
  }
  const rows = compareCategories(spentBy(data.txns, month), spentBy(prevTxns, prev))
  const cause = rows.filter(c => !c.same && Math.sign(c.deltaCents) === Math.sign(diff)).sort((a, b) => Math.abs(b.deltaCents) - Math.abs(a.deltaCents))[0]
  // A janela fica nos 6 meses até hoje; só anda para trás quando o mês escolhido sai dela.
  const months = spentByMonth(data.txns, spendCat, month < addMonths(thisMonth, -5) ? addMonths(month, 5) : thisMonth, 6)
  // o mês a mês de cada categoria: 12 meses, com a mesma regra
  const ultimo = month < addMonths(thisMonth, -11) ? addMonths(month, 11) : thisMonth
  const history = Array.from({ length: 12 }, (_, i) => addMonths(ultimo, i - 11)).map(m => ({ month: m, by: spentBy(data.txns, m) }))
  const avg = Math.round(months.reduce((s, m) => s + m.cents, 0) / months.length)
  const maiores = topSpending(data.txns, spendCat, month, Infinity), top = maiores.slice(0, 5)
  const nome = (description: string) => gastos.alias(description) ?? txnName(description)
  const open = (f: Partial<typeof NO_FILTER>) => { setFilter({ ...NO_FILTER, ...f }); onOpenLancamentos() }

  // o mesmo número do card Guardado do Início: não é gasto, mas saiu da conta no mês
  const guardado = [...guardadoPorMes(data.txns, gastos.categorize, c => planKindOf(c, byId) === 'guardado', new Set(orcamento.data.reservas)).values()].reduce((s, porMes) => s + (porMes.get(month) ?? 0), 0)
  const kept = Math.round((guardado / (guardado + totals.spentCents)) * 100)

  return (
    <>
      <GastosHeader title="Gastos" />
        <HeroCard label={`Em ${cur} você gastou`} value={<Money cents={totals.spentCents} />} side={guardado > 0
          ? <HeroLinhas items={[{ label: 'Investiu e guardou', value: <span title="Já descontados os resgates"><Money cents={guardado} /></span> }, { label: 'Continua seu', value: `${kept}%` }]} />
          : !simples && <div className="w-full shrink-0 sm:w-48">
            <Sparkline values={months.map(m => m.cents)} at={months.findIndex(m => m.month === month)} />
            <div className="flex justify-between text-2xs text-muted-foreground"><span>{monthName(months[0].month).slice(0, 3).toLowerCase()}</span><span>{monthName(months[5].month).slice(0, 3).toLowerCase()}</span></div>
            <div className="text-2xs text-muted-foreground">média {formatBRL(avg)}</div>
          </div>}>
              {diff === 0 ? `Igual a ${prevName} até o mesmo dia.` : <>
                <b className="font-semibold text-foreground">{formatBRL(Math.abs(diff))} a {diff > 0 ? 'mais' : 'menos'}</b> que {prevName} {isCurrent ? 'até o mesmo dia' : 'inteiro'}
                {!simples && cmp.previousSameDayCents > 0 && ` (${diff > 0 ? '+' : '−'}${Math.round((Math.abs(diff) / cmp.previousSameDayCents) * 100)}%)`}.
                {!simples && cause && <> {diff > 0 ? 'A maior parte veio de' : 'A maior queda foi em'} <b className="font-semibold text-foreground">{label(byId.get(cause.id) ?? null)}</b>.</>}
              </>}
        </HeroCard>

        <PorCategoria rows={rows} byId={byId} month={month} thisMonth={thisMonth} simples={simples} history={history}
          compras={id => maiores.filter(t => topId(spendCat(t)) === id).map(t => ({ id: t.id, date: t.date, name: nome(t.description), cents: -t.amountCents }))}
          prevLabel={isCurrent ? `${prevName} até o dia ${cmp.day}` : prevName} onOpen={id => open({ categoryId: id })} onMonth={setMonth} />

        <Card className="gap-2">
          <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Maiores gastos do mês</h2>
            <Button variant="ghost" size="sm" className="-mr-3" onClick={() => open({})}>Ver lançamentos</Button></div>
          {top.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum gasto neste mês.</p> : (
            <div className="-mx-3">
              {top.map(t => {
                const c = spendCat(t), categoria = c ? byId.get(c.id) ?? c : null
                return (
                  <Button key={t.id} variant="ghost" className="h-auto w-full justify-start gap-3.5 rounded-2xl px-3 py-2 font-normal" onClick={() => open({ search: t.description })}>
                    <CategoryIcon category={categoria} />
                    <span className="min-w-0 flex-1 text-left" title={t.description}>
                      <span className="block truncate font-semibold">{nome(t.description)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{label(categoria)}, dia {t.date.slice(8, 10)}{t.pending ? ', pendente' : ''}</span></span>
                    <Money cents={-t.amountCents} plain className="font-semibold" />
                  </Button>
                )
              })}
            </div>
          )}
        </Card>
        {!simples && <p className="text-xs text-muted-foreground">Pagamento de fatura, transferências, investimentos e o que vai para Guardado não entram no gasto.</p>}
    </>
  )
}
