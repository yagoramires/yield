import { Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSession } from '../cloud/session'
import { invokeData, supabase } from '../cloud/supabase'
import { createApi } from '../cloud/remote'
import { personCard } from '../domain/pessoa'
import { goalsFor } from '../domain/orcamento'
import { monthOf } from '../domain/money'
import { monthName } from '../domain/text'
import { categorizer, todayISO } from '../state/DataProvider'
import { ago } from '../ui/SyncStatus'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Carregando } from '@/components/Carregando'
import { Money } from '@/components/Money'
import { Skeleton } from '@/components/ui/skeleton'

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
export function Pessoas({ onOpen, onConvidar }: { onOpen(owner: string, name: string): void; onConvidar(): void }) {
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

  const MSG = 'text-sm text-muted-foreground', GRADE = 'grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3'
  return (
    <>
      <PageHeader title="Pessoas" subtitle={`Quem você acompanha, com o mês de ${monthName(monthOf(todayISO())).toLowerCase()} de cada um.`} actions={<Button onClick={onConvidar}><Mail aria-hidden />Convidar</Button>} />
      {error ? <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : people === null ? (
        <Carregando label="Carregando as pessoas…" className={GRADE}>
          {[0, 1, 2].map(i => (
            <Card key={i} className="gap-0">
              <div className="mb-4.5 flex items-center gap-3"><Skeleton className="size-9 shrink-0 rounded-full" /><Skeleton className="h-4 w-28" /></div>
              <Skeleton className="h-3 w-36" /><Skeleton className="mt-2 h-8 w-40" />
              <Skeleton className="mt-3.5 h-3 w-44" /><Skeleton className="mt-2 h-3 w-32" />
              <Skeleton className="mt-5.5 h-9 w-full rounded-full" />
            </Card>
          ))}
        </Carregando>
      ) : people.length === 0 ? (
        <Card><p className={MSG}>Ninguém aceitou seu convite ainda.</p></Card>
      ) : (
        <div className={GRADE}>
          {people.map(({ id, name, card }) => {
            const passou = (card?.sobraCents ?? 0) < 0
            return (
              <Card key={id} className="min-w-0 gap-0">
                <div className="mb-4.5 flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/12 text-sm font-semibold text-primary uppercase" aria-hidden>{name.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('')}</span>
                  <h2 className="min-w-0 truncate text-sm font-semibold">{name}</h2>
                </div>
                {card === null ? <p className="text-xs text-muted-foreground">Não foi possível carregar os dados.</p> : <>
                  <p className="text-xs text-muted-foreground">{passou ? 'Passou das metas do mês' : 'Sobra das metas do mês'}</p>
                  {card.sobraCents === null ? <p className="text-2xl font-semibold tracking-tight sm:text-3xl">Sem metas</p>
                    : <Money cents={card.sobraCents} tone={passou ? 'destructive' : undefined} className="cifra-g text-2xl font-semibold tracking-tight sm:text-3xl" />}
                  <p className="mt-2 text-xs text-muted-foreground">{card.estouradasNomes.length ? `Passou em ${card.estouradasNomes.join(', ')}` : 'Nenhuma categoria passou da meta'}</p>
                  <p className="text-xs text-muted-foreground">{card.lastSync ? `Sincronizado ${ago(card.lastSync)}` : 'Ainda não sincronizado'}</p>
                </>}
                <div className="mt-auto pt-4.5"><Button variant="secondary" className="w-full" onClick={() => onOpen(id, name)}>Abrir</Button></div>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
