import type { ReactNode } from 'react'
import { HERO_NUMBER } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { Cents } from '../../domain/types'

export interface LinhaExtrato { nome: string; cents: Cents; nota?: ReactNode; partes?: { id: string; nome: string; cents: Cents }[] }

/** Topo do Início: a conta de cima para baixo, uma linha por passo, e o resultado no fim. */
export function Extrato({ titulo, linhas, resultado, total, children }: { titulo: string; linhas: LinhaExtrato[]; resultado: string; total: Cents; children: ReactNode }) {
  return (
    <Card data-bloco className="gap-0 bg-bloco p-5 shadow-none sm:px-7 sm:py-6.5">
      <h2 className="mb-2 text-base font-semibold">{titulo}</h2>
      <dl className="text-sm">
        {linhas.map(l => (
          <div key={l.nome} className="py-1.5">
            <div className="flex items-baseline justify-between gap-6">
              <dt className="min-w-0">{l.nome}{l.nota && <span className="text-xs text-muted-foreground"> {l.nota}</span>}</dt>
              <dd className="shrink-0 text-base font-semibold"><Money cents={Math.abs(l.cents)} sign={l.cents < 0 ? '−' : undefined} plain /></dd>
            </div>
            {l.partes?.map(p => (
              <div key={p.id} className="flex items-baseline justify-between gap-6 pt-1.5 pl-4 text-xs text-muted-foreground">
                <dt className="min-w-0 truncate">{p.nome}</dt><dd className="shrink-0"><Money cents={p.cents} plain /></dd>
              </div>
            ))}
          </div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t-2 border-foreground pt-3.5">
        <p className="text-sm">{resultado}</p>
        {/* o texto já diz se falta ou sobra: o número vai sem sinal */}
        <p className={cn('whitespace-nowrap', HERO_NUMBER, total < 0 && 'text-destructive')}><Money cents={Math.abs(total)} /></p>
      </div>
      {children}
    </Card>
  )
}
