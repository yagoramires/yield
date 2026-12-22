import { custos, GOAL_VARIAVEIS, goalsFor, restanteVariaveis } from '../domain/orcamento'
import { budgetTone } from '../domain/inicio'
import { nextCharges } from './categorias/build'
import { cleanDescription } from './lancamentos/build'
import { NextCharges } from './assinaturas/NextCharges'
import { CategoryIcon } from '../ui/CategoryIcon'
import { EditedBy } from '../ui/EditedBy'
import { useHideValues } from '../ui/HideValues'
import { monthOf } from '../domain/money'
import { todayISO, useData } from '../state/DataProvider'

const TONE = { verde: 'var(--accent-mark)', amarelo: 'var(--warn)', vermelho: 'var(--negative)' }

/** Tela inicial do modo simples: quanto ainda dá para gastar, as categorias com meta, os últimos gastos e as próximas cobranças. */
export function Inicio({ onNavigate }: { onNavigate(route: 'orcamento'): void }) {
  const { gastos, orcamento } = useData()
  const { brl, cents } = useHideValues()
  const { data, categorize, subscriptions } = gastos
  const { data: o } = orcamento
  const today = todayISO()
  const month = monthOf(today) // o mês atual de verdade, não o que o Orçamento está navegando
  const goals = goalsFor(o.goals, o.months, month, data.categories)
  const rows = custos(o.lines, data.txns, categorize, month, goals, new Set(o.fixedCategories))
  const sobraCents = restanteVariaveis(rows)
  const bars = rows.variaveis.filter(r => r.goalCents !== null && r.categoryId !== null)
  const name = (id: string | null) => data.categories.find(c => c.id === id)?.name ?? 'Sem categoria'
  const last = [...rows.variaveis, ...rows.fixas].flatMap(r => r.txns).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10)
  const soon = nextCharges(subscriptions, today)

  return (
    <>
      <h1>Início</h1>
      <div className="card" style={{ textAlign: 'center' }}>
        {sobraCents === null ? (
          <>
            <div className="muted">Você ainda não tem metas neste mês.</div>
            <div className="btns" style={{ justifyContent: 'center', marginTop: 10 }}><button className="b pri" onClick={() => onNavigate('orcamento')}>Defina metas no Orçamento</button></div>
          </>
        ) : (
          <>
            <div className="muted">{sobraCents < 0 ? 'Passou das metas deste mês' : 'Ainda dá para gastar este mês'}</div>
            <div className={`costs-big ${sobraCents < 0 ? 'dn' : ''}`} style={{ fontSize: 36 }}>{brl(Math.abs(sobraCents))}</div>
            {goals.get(GOAL_VARIAVEIS) === undefined && <div className="muted" style={{ fontSize: 12 }}>soma das metas por categoria</div>}
          </>
        )}
      </div>

      {bars.length > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          {bars.map(r => {
            const tone = budgetTone(r.realCents, r.goalCents!)
            const pct = r.goalCents! > 0 ? Math.min(100, Math.round((r.realCents / r.goalCents!) * 100)) : r.realCents > 0 ? 100 : 0
            return (
              <div key={r.categoryId} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: 'var(--strong)' }}>{name(r.categoryId)}</span>
                  <span className="muted">{cents(r.realCents)} de {cents(r.goalCents!)}</span>
                </div>
                <div role="progressbar" aria-label={name(r.categoryId)} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ height: 8, borderRadius: 4, background: 'var(--border)', marginTop: 4 }}>
                  <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: TONE[tone] }} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      <h2 style={{ marginTop: 16 }}>Últimos gastos</h2>
      {last.length === 0 ? <div className="muted">Nenhum gasto neste mês.</div> : (
        <div className="card" style={{ padding: 0 }}>
          {last.map(t => {
            const c = data.categories.find(x => x.id === categorize(t)?.id) ?? null
            return (
              <div key={t.id} className="lrow">
                <CategoryIcon category={c} />
                <div className="lmid">
                  <div className="lname">{cleanDescription(t.description).name}</div>
                  <div className="lsub"><span>{c?.name ?? 'Sem categoria'}</span><EditedBy updatedBy={t.updatedBy} /></div>
                </div>
                <div className="lval">{cents(Math.abs(t.amountCents))}</div>
              </div>
            )
          })}
        </div>
      )}

      {soon.list.length > 0 && <>
        <h2 style={{ marginTop: 16 }}>Próximas cobranças</h2>
        <NextCharges list={soon.list.slice(0, 5)} today={today} format={cents} />
      </>}
    </>
  )
}
