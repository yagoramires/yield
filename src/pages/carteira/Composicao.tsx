import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { cn } from '@/lib/utils'
import type { Secao } from './build'
import { pct } from './fmt'
import { COLORS, pctText } from './Segmentos'

/** Do que a classe é feita (renda fixa, exterior, cripto…): uma barra e a lista de cada divisão. */
export function Composicao({ secoes }: { secoes: Secao[] }) {
  return secoes.map(({ title, fatias }) => {
    const linhas = fatias.map((f, i) => ({ ...f, color: f.resto ? 'var(--muted-foreground)' : COLORS[i % COLORS.length] }))
    return (
      <section key={title} className="flex flex-col gap-3">
        <h3 className="text-base font-semibold">{title}</h3>
        <StackedBar legend={false} segments={linhas.map(f => ({ label: f.label, value: f.valueCents, color: f.color }))} />
        <ul className="flex flex-col text-sm">
          {linhas.map((f, i) => (
            <li key={i} className="flex items-center gap-2 border-b py-2 last:border-0">
              <span className="size-2.5 shrink-0 rounded-xs" style={{ background: f.color }} />
              <span className="min-w-0 flex-1 truncate" title={f.label}>{f.label} <span className="text-xs text-muted-foreground">{pctText(f.pct * 100)}</span></span>
              {f.gainPct !== null && <span className={cn('shrink-0 text-xs', f.gainPct > 0 ? 'text-pos' : f.gainPct < 0 ? 'text-destructive' : 'text-muted-foreground')}>{f.usd && 'US$ '}{pct(f.gainPct)}</span>}
              <Money cents={f.valueCents} className="w-28 shrink-0 text-right" />
            </li>
          ))}
        </ul>
      </section>
    )
  })
}
