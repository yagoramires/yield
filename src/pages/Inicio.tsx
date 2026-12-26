import { custos, GOAL_VARIAVEIS, goalsFor, restanteVariaveis } from '../domain/orcamento'
import { budgetTone } from '../domain/inicio'
import { nextCharges } from './categorias/build'
import { cleanDescription } from './lancamentos/build'
import { CategoryIcon, LetterGlyph } from '../ui/CategoryIcon'
import { EditedBy } from '../ui/EditedBy'
import { useHideValues } from '../ui/HideValues'
import { monthOf } from '../domain/money'
import { todayISO, useData } from '../state/DataProvider'
import { brDay } from '../domain/text'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

// cor da barra pela distância da meta (o indicador do Progress é o filho)
const TONE = { verde: '[&>*]:bg-primary', amarelo: '[&>*]:bg-sav', vermelho: '[&>*]:bg-destructive' }
const WEEKDAY = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Tela inicial do modo simples: quanto ainda dá para gastar, as categorias com meta, os últimos gastos e as próximas cobranças. */
export function Inicio({ onNavigate }: { onNavigate(route: 'orcamento'): void }) {
  const { gastos, orcamento } = useData()
  const { brl, cents } = useHideValues()
  const { data, categorize, subscriptions } = gastos
  const { data: o } = orcamento
  const today = todayISO()
  const month = monthOf(today) // o mês atual de verdade, não o que o Orçamento está navegando
  const goals = goalsFor(o.goals, o.months, month, data.categories)
  const rows = custos(o.lines, data.txns, categorize, month, goals, new Set(o.fixedCategories), gastos.subscriptions)
  const sobraCents = restanteVariaveis(rows)
  const bars = rows.variaveis.filter(r => r.goalCents !== null && r.categoryId !== null)
  const name = (id: string | null) => data.categories.find(c => c.id === id)?.name ?? 'Sem categoria'
  const last = [...rows.variaveis, ...rows.fixas].flatMap(r => r.txns).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
  const soon = nextCharges(subscriptions, today)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Início" subtitle="o mês atual, sem planilha" className="mb-0" />
      <Card className="items-center gap-1 p-6 text-center">
        {sobraCents === null ? (
          <>
            <p className="text-sm text-muted-foreground">Você ainda não tem metas neste mês.</p>
            <Button className="mt-2" onClick={() => onNavigate('orcamento')}>Defina metas no Orçamento</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{sobraCents < 0 ? 'Passou das metas deste mês' : 'Ainda dá para gastar este mês'}</p>
            <p className={cn('font-mono text-4xl font-bold tracking-tight tabular-nums', sobraCents < 0 ? 'text-destructive' : 'text-foreground')}>{brl(Math.abs(sobraCents))}</p>
            {goals.get(GOAL_VARIAVEIS) === undefined && <p className="text-xs text-muted-foreground">soma das metas por categoria</p>}
          </>
        )}
      </Card>

      {bars.length > 0 && (
        <Card className="gap-3 p-4">
          {bars.map(r => {
            const tone = budgetTone(r.realCents, r.goalCents!)
            const pct = r.goalCents! > 0 ? Math.min(100, Math.round((r.realCents / r.goalCents!) * 100)) : r.realCents > 0 ? 100 : 0
            return (
              <div key={r.categoryId} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-foreground">{name(r.categoryId)}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{cents(r.realCents)} de {cents(r.goalCents!)}</span>
                </div>
                <Progress value={pct} aria-label={name(r.categoryId)} className={cn('h-2 bg-muted', TONE[tone])} />
              </div>
            )
          })}
        </Card>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground">Últimos gastos</h2>
        {last.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum gasto neste mês.</p> : (
          <Card className="gap-0 divide-y p-0">
            {last.map(t => {
              const c = data.categories.find(x => x.id === categorize(t)?.id) ?? null
              return (
                <div key={t.id} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
                  <CategoryIcon category={c} size={28} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{cleanDescription(t.description).name}</div>
                    <div className="truncate text-xs text-muted-foreground">{c?.name ?? 'Sem categoria'} <EditedBy updatedBy={t.updatedBy} /></div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums">{cents(Math.abs(t.amountCents))}</span>
                </div>
              )
            })}
          </Card>
        )}
      </section>

      {soon.list.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-foreground">Próximas cobranças</h2>
          <div className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-5">
            {soon.list.slice(0, 5).map(s => (
              <Card key={s.merchantKey} className={cn('min-w-0 gap-0.5 p-3', s.nextDate <= today && 'border-primary/50')}>
                <span className="truncate text-xs text-muted-foreground">{s.nextDate === today ? 'Hoje' : s.nextDate < today ? 'Atrasada' : WEEKDAY[new Date(`${s.nextDate}T12:00:00`).getDay()]} · {brDay(s.nextDate)}</span>
                <span className="my-1 flex min-w-0 items-center gap-2"><LetterGlyph name={gastos.alias(s.name) ?? cleanDescription(s.name).name} size={24} /><span className="truncate text-sm font-medium text-foreground">{gastos.alias(s.name) ?? cleanDescription(s.name).name}</span></span>
                <span className="font-mono text-sm tabular-nums">{cents(s.amountCents)}</span>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
