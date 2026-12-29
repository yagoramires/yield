import { useState } from 'react'
import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { PlanKind } from '../../domain/categoriaPlano'
import { POTE_LABEL, POTES, potesDoMes, type LinhaPlano, type Pote } from '../../domain/potes'
import type { Cents } from '../../domain/types'
import { Select } from '../../ui/Select'

const OPCOES = [{ value: '', label: 'Padrão do bloco' }, ...POTES.map(p => ({ value: p, label: POTE_LABEL[p] }))]

const COR: Record<Pote, string> = { custos_fixos: 'var(--chart-1)', conforto: 'var(--chart-2)', metas: 'var(--chart-5)', prazeres: 'var(--cls-exterior)', liberdade: 'var(--chart-4)', conhecimento: 'var(--cls-dolar)' }
const cor = (p: Pote | null) => (p ? COR[p] : 'var(--chart-3)')
const nome = (p: Pote | null) => (p ? POTE_LABEL[p] : 'Sem pote')

/** Card "Para onde foi o que entrou": o que saiu no mês, por pote, e quanto isso é do que entrou. */
export function Potes({ linhas, cats, kinds, potes, entrouCents, busy, onSave }: {
  linhas: LinhaPlano[]
  cats: { id: string; name: string; parentId: string | null }[]
  kinds: Map<string, PlanKind | 'entrada'>
  potes: Record<string, Pote>
  entrouCents: Cents
  busy: boolean
  onSave(potes: Record<string, Pote>): void
}) {
  const [editing, setEditing] = useState(false)
  const rows = potesDoMes(linhas, cats, potes)
  const saiu = rows.reduce((s, r) => s + r.realizadoCents, 0)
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
      <Card className="gap-0">
        <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Para onde foi o que entrou</h2>
          <Button size="sm" variant="ghost" className="-my-1 -mr-3 text-primary" onClick={() => setEditing(true)}>Escolher potes</Button></div>
        {rows.some(r => r.realizadoCents > 0) ? <>
          <StackedBar legend={false} className="my-4" segments={rows.map(r => ({ label: nome(r.pote), value: r.realizadoCents, color: cor(r.pote) }))} />
          <ul className="divide-y text-sm">
            {rows.map(({ pote, realizadoCents }) => (
              <li key={pote ?? 'sem'} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="size-2.5 shrink-0 rounded-xs" style={{ background: cor(pote) }} />
                <span className="min-w-0 flex-1 truncate">{nome(pote)}</span>
                <span className="text-muted-foreground"><Money cents={realizadoCents} sign={realizadoCents < 0 ? '−' : undefined} plain /></span>
                <span className="w-12 text-right font-semibold tabular-nums">{entrouCents > 0 ? `${Math.round((realizadoCents / entrouCents) * 100)}%` : '—'}</span>
              </li>
            ))}
          </ul>
          {entrouCents > 0 && saiu > entrouCents && <p className="mt-2 text-xs text-muted-foreground">Dá mais de 100% porque saiu mais do que entrou neste mês.</p>}
        </> : <p className="mt-2 text-sm text-muted-foreground">Nada saiu neste mês.</p>}
      </Card>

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
