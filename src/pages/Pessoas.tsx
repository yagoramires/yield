import { useEffect, useState } from 'react'
import { useSession } from '../cloud/session'
import { invokeData, supabase } from '../cloud/supabase'
import { createApi } from '../cloud/remote'
import { personCard } from '../domain/pessoa'
import { goalsFor } from '../domain/orcamento'
import { formatBRL, monthOf } from '../domain/money'
import { categorizer, todayISO } from '../state/DataProvider'
import { ago } from '../ui/SyncStatus'

interface Person { id: string; name: string; card: ReturnType<typeof personCard> & { estouradasNomes: string[] } | null /* null: não carregou */ }

// os dados de cada pessoa vêm pela função `data`, que confere o vínculo ativo
async function loadPerson(id: string, name: string): Promise<Person> {
  try {
    const api = createApi(invokeData, id)
    const [g, o] = await Promise.all([api.gastosRepo.loadGastos(), api.orcamentoRepo.loadOrcamento()])
    const month = monthOf(todayISO()) // o mês atual de verdade; sem linha de orçamento nele, goalsFor vem vazio (sem metas)
    const card = personCard({
      lines: o.lines, txns: g.txns, cat: categorizer(g).categorize, month, goals: goalsFor(o.goals, o.months, month, g.categories),
      fixed: new Set(o.fixedCategories),
      lastSync: g.accounts.map(a => a.lastSyncAt).filter((x): x is string => !!x).sort().at(-1) ?? null,
    })
    return { id, name, card: { ...card, estouradasNomes: card.estouradas.map(c => g.categories.find(x => x.id === c)?.name ?? c) } }
  } catch { return { id, name, card: null } }
}

/** Gestor: um card por pessoa acompanhada (vínculo ativo); abrir mostra o app como a pessoa. */
export function Pessoas({ onOpen }: { onOpen(owner: string, name: string): void }) {
  const me = useSession()?.userId
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!me) return
    let cancelled = false
    ;(async () => {
      const { data: links, error: e1 } = await supabase.from('links').select('user_id').eq('gestor_id', me).eq('status', 'active').order('created_at')
      const ids = (links ?? []).map(l => l.user_id as string)
      const { data: names, error: e2 } = ids.length ? await supabase.from('profiles').select('id, name').in('id', ids) : { data: [], error: null }
      if (e1 || e2) { if (!cancelled) setError('Não foi possível carregar as pessoas.'); return }
      const list = await Promise.all(ids.map(id => loadPerson(id, names?.find(p => p.id === id)?.name ?? '…')))
      if (!cancelled) setPeople(list)
    })()
    return () => { cancelled = true }
  }, [me])

  return (
    <>
      <h1>Pessoas</h1>
      {error ? <div className="note">{error}</div> : people === null ? <div className="muted">Carregando…</div> : people.length === 0 ? (
        <div className="muted">Ninguém aceitou seu convite ainda. Convide em Configurações › Acompanhamento.</div>
      ) : (
        <div className="kpis" style={{ gridAutoFlow: 'row', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {people.map(p => (
            <div className="k" key={p.id}>
              <div className="t2" style={{ color: 'var(--strong)' }}>{p.name}</div>
              {p.card === null ? <div className="s muted">Não foi possível carregar os dados.</div> : <>
                <div className="muted" style={{ marginTop: 6 }}>Sobra das metas no mês</div>
                <div className={`v ${p.card.sobraCents !== null && p.card.sobraCents < 0 ? 'dn' : ''}`}>{p.card.sobraCents === null ? 'Sem metas' : formatBRL(p.card.sobraCents)}</div>
                <div className={`s ${p.card.estouradasNomes.length ? 'dn' : 'muted'}`}>{p.card.estouradasNomes.length ? `Estourou: ${p.card.estouradasNomes.join(', ')}` : 'Nenhuma meta estourada'}</div>
                <div className="s muted">{p.card.lastSync ? `Sincronizado ${ago(p.card.lastSync)}` : 'Ainda não sincronizado'}</div>
              </>}
              <div className="btns" style={{ marginTop: 8 }}><button className="b pri" onClick={() => onOpen(p.id, p.name)}>Abrir</button></div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
