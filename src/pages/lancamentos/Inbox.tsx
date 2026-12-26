import { Info, Search } from 'lucide-react'
import { useState } from 'react'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { PlanCategory } from '../../domain/categoriaPlano'
import type { Account, Txn } from '../../domain/records'
import { cleanDescription, txnName, shortAccountLabel, suggestRulePattern, type InboxItem } from './build'
import { CategoryPicker } from './CategoryPicker'
import { CategoryPill } from './cats'

const SHOWN = 3
const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric' }).replace('.', '')

/** Card "Pra categorizar": um clique numa sugestão salva; "sempre que aparecer" vira regra. */
export function Inbox({ items, alias, byId, label, accounts, busy, onPick }: {
  items: InboxItem[]; alias(description: string): string | undefined; byId: Map<string, PlanCategory>; label(c: PlanCategory | null): string; accounts: Map<string, Account>; busy: boolean
  onPick(t: Txn, categoryId: string, always: boolean): void
}) {
  const [all, setAll] = useState(false)
  const [always, setAlways] = useState<Record<string, boolean>>({})
  if (!items.length) return null
  const shown = all ? items : items.slice(0, SHOWN)

  return (
    <Card className="mb-4 gap-0 p-4">
      <div className="mb-1 flex items-center gap-2">
        <h2 className="text-sm font-semibold">Pra categorizar</h2>
        <Badge variant="outline" className="border-s-duvida/40 text-s-duvida"><span className="size-1.5 rounded-full bg-s-duvida" aria-hidden />{items.length}</Badge>
        <span className="ml-auto text-xs text-muted-foreground max-sm:hidden">um clique e pronto{items.length > SHOWN && !all ? ` · mostrando ${SHOWN}` : ''}</span>
      </div>
      <div className="divide-y">
        {shown.map(({ txn: t, transfer, lastId, suggestions }) => {
          const { via } = cleanDescription(t.description), name = alias(t.description) ?? txnName(t.description)
          const last = lastId ? byId.get(lastId) ?? null : null
          const pattern = suggestRulePattern(t.description)
          const hint = last ? (transfer ? <>Da última vez que foi pra {name}, você pôs em <b className="font-medium text-foreground">{label(last)}</b></> : <>Você já pôs aqui em <b className="font-medium text-foreground">{label(last)}</b></>)
            : transfer ? 'Primeira vez pra esse destino' : 'Sem histórico parecido'
          return (
            <div key={t.id} className={cn('flex flex-col gap-2 py-3', transfer && 'my-2 rounded-lg border border-sav/40 bg-sav/5 px-3')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium" title={t.description}>{name}</div>
                  <div className="truncate text-xs text-muted-foreground">{[weekday(t.date), via, shortAccountLabel(accounts.get(t.accountId))].filter(Boolean).join(' · ')}{transfer && ' → conta sua'}</div>
                  <div className="text-xs text-muted-foreground">{hint}</div>
                </div>
                <Money cents={t.amountCents} sign="−" className={cn('text-sm font-semibold', transfer && 'text-sav')} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {suggestions.map((s, i) => (
                  <Button key={s.categoryId} variant="outline" size="sm" disabled={busy} className={cn('h-7 px-2', i === 0 && 'border-primary/70 bg-primary/10 dark:border-primary/60 dark:bg-primary/10')}
                    onClick={() => onPick(t, s.categoryId, !transfer && !!always[t.id])}>
                    <CategoryPill category={byId.get(s.categoryId) ?? null} byId={byId} fallbackSub={s.categoryId === 'transferencia' ? 'Entre contas suas' : undefined} className="bg-transparent px-0" />
                    {s.last && <span className="text-2xs text-muted-foreground">última</span>}
                  </Button>
                ))}
                <CategoryPicker disabled={busy} onPick={id => onPick(t, id, !transfer && !!always[t.id])}
                  trigger={<Button variant="outline" size="sm" className="h-7 px-2 font-normal"><Search aria-hidden />Outra</Button>} />
                {!transfer && pattern && (
                  <div className="flex min-w-0 items-center gap-2 sm:ml-auto">
                    <Checkbox id={`always-${t.id}`} checked={!!always[t.id]} onCheckedChange={v => setAlways({ ...always, [t.id]: v === true })} />
                    <Label htmlFor={`always-${t.id}`} className="truncate text-xs font-normal text-muted-foreground">sempre que aparecer “{pattern}”</Label>
                  </div>
                )}
              </div>
              {transfer && (
                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Pra conta sua, o yield não decide sozinho: sugere a última categoria que você usou. Se for Guardado, não entra nos gastos do mês.
                </p>
              )}
            </div>
          )
        })}
      </div>
      {items.length > SHOWN && (
        <Button variant="link" size="sm" className="mx-auto mt-1 text-foreground underline" onClick={() => setAll(!all)}>{all ? 'mostrar menos' : `ver as outras ${items.length - SHOWN}`}</Button>
      )}
    </Card>
  )
}
