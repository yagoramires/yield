import { useEffect, useState } from 'react'
import { useSession } from '../cloud/session'
import { invokeData, supabase } from '../cloud/supabase'
import { createApi } from '../cloud/remote'
import { personCard } from '../domain/pessoa'
import { goalsFor } from '../domain/orcamento'
import { formatBRL, monthOf } from '../domain/money'
import { categorizer, todayISO } from '../state/DataProvider'
import { ago } from '../ui/SyncStatus'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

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

  const MSG = 'text-sm text-muted-foreground'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Pessoas" subtitle="quem você acompanha" className="mb-0" />
      {error ? <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div> : people === null ? <p className={MSG}>Carregando…</p> : people.length === 0 ? (
        <p className={MSG}>Ninguém aceitou seu convite ainda. Convide em Configurações › Acompanhamento.</p>
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {people.map(p => (
            <Card key={p.id} className="h-full min-w-0 gap-1 p-4">
              <h2 className="truncate text-sm font-semibold text-foreground">{p.name}</h2>
              {p.card === null ? <p className="truncate text-xs text-muted-foreground">Não foi possível carregar os dados.</p> : <>
                <p className="mt-1.5 text-xs text-muted-foreground">Sobra das metas no mês</p>
                <p className={cn('truncate font-mono text-lg font-semibold tracking-tight tabular-nums', p.card.sobraCents !== null && p.card.sobraCents < 0 ? 'text-destructive' : 'text-foreground')}>{p.card.sobraCents === null ? 'Sem metas' : formatBRL(p.card.sobraCents)}</p>
                <p className={cn('truncate text-xs', p.card.estouradasNomes.length ? 'text-destructive' : 'text-muted-foreground')}>{p.card.estouradasNomes.length ? `Estourou: ${p.card.estouradasNomes.join(', ')}` : 'Nenhuma meta estourada'}</p>
                <p className="truncate text-xs text-muted-foreground">{p.card.lastSync ? `Sincronizado ${ago(p.card.lastSync)}` : 'Ainda não sincronizado'}</p>
              </>}
              <Button size="sm" className="mt-auto self-start" onClick={() => onOpen(p.id, p.name)}>Abrir</Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
