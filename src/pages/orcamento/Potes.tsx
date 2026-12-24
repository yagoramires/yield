import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { PlanKind } from '../../domain/categoriaPlano'
import { POTE_LABEL, POTES, potesDoMes, type LinhaPlano, type Pote } from '../../domain/potes'
import type { Cents } from '../../domain/types'
import { Select } from '../../ui/Select'
import { Bar } from './PlanoBloco'

const OPCOES = [{ value: '', label: 'Padrão do bloco' }, ...POTES.map(p => ({ value: p, label: POTE_LABEL[p] }))]

/** Card "Potes": o mesmo plano do mês, agrupado por pote. */
export function Potes({ linhas, cats, kinds, potes, rendaCents, busy, onSave }: {
  linhas: LinhaPlano[]
  cats: { id: string; name: string; parentId: string | null }[]
  kinds: Map<string, PlanKind | 'entrada'>
  potes: Record<string, Pote>
  rendaCents: Cents
  busy: boolean
  onSave(potes: Record<string, Pote>): void
}) {
  const [editing, setEditing] = useState(false)
  const rows = potesDoMes(linhas, cats, potes)
  // "Sem pote" aparece sempre: é por ela que se abre o editor
  const semPote = rows.find(r => r.pote === null) ?? { pote: null, planejadoCents: null, realizadoCents: 0 }
  const pais = cats.filter(c => c.parentId === null && ['fixo', 'variavel', 'guardado'].includes(kinds.get(c.id) ?? ''))
    .sort((a, b) => a.name.localeCompare(b.name))
  const atribuir = (id: string, pote: string) => {
    const next = { ...potes }
    if (pote) next[id] = pote as Pote
    else delete next[id]
    onSave(next)
  }

  return (
    <>
      <Collapsible className="rounded-lg border bg-card">
        <CollapsibleTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-left">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">Potes</span>
            <span className="block text-xs text-muted-foreground">realizado <Money cents={rows.reduce((s, r) => s + r.realizadoCents, 0)} /> de <Money cents={rows.reduce((s, r) => s + (r.planejadoCents ?? 0), 0)} /> planejado</span>
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t px-4 pb-3">
          {[...rows.filter(r => r.pote !== null), semPote].map(({ pote, planejadoCents, realizadoCents }) => (
            <div key={pote ?? 'sem'} className="flex flex-col gap-1.5 border-t py-2.5 first:border-t-0">
              <div className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{pote ? POTE_LABEL[pote] : 'Sem pote'}</span>
                {!pote && <Button size="xs" variant="link" onClick={() => setEditing(true)}>atribuir</Button>}
                <span className="text-xs text-muted-foreground">{rendaCents > 0 ? `${Math.round((realizadoCents / rendaCents) * 100)}% da renda` : '—'}</span>
              </div>
              {/* sem meta não há o que encher: barra vazia */}
              <Bar real={planejadoCents === null ? 0 : realizadoCents} plan={planejadoCents ?? 0} tone={pote === 'liberdade' || pote === 'metas' ? 'sav' : undefined} />
              <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                <span>planejado {planejadoCents === null ? 'sem meta' : <Money cents={planejadoCents} />}</span>
                <span>realizado <Money cents={realizadoCents} /></span>
                <span>restante {planejadoCents === null ? '—' : <Money cents={planejadoCents - realizadoCents} />}</span>
              </div>
            </div>
          ))}
        </CollapsibleContent>
      </Collapsible>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Atribuir potes</DialogTitle>
            <DialogDescription>As subcategorias seguem o pote da categoria. A mudança salva na hora.</DialogDescription>
          </DialogHeader>
          <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
            {pais.map(c => (
              <div key={c.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                {/* trava enquanto salva: cada escrita grava o mapa inteiro */}
                <Select small ariaLabel={`Pote de ${c.name}`} value={potes[c.id] ?? ''} options={OPCOES} disabled={busy} onChange={v => atribuir(c.id, v)} />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
