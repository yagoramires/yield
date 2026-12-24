import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { ChartContainer } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { isMasked } from '../domain/money'

/** Rótulo curto de eixo e barra: 6.482,17 → "6,5 mil"; abaixo de mil, o inteiro. */
export function shortBRL(cents: number): string {
  if (isMasked()) return '•••'
  const r = cents / 100
  if (Math.abs(r) < 1000) return String(Math.round(r))
  return `${(r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
}

/** Linha só faz sentido com 2 pontos ou mais; com menos o gráfico vira o texto de `SemDados`. */
export const temSerie = (values: (number | null)[]): boolean => values.filter(v => v !== null).length >= 2

/** Ocupa o lugar do gráfico (mesma altura, via `className`) quando não há série. */
export function SemDados({ className }: { className?: string }) {
  return <p className={cn('flex items-center justify-center text-sm text-muted-foreground', className)}>Sem dados no período</p>
}

/** Linha da dica dos gráficos: bolinha da cor, nome e valor já formatado. */
export function TipRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div className="flex w-full items-center gap-2 whitespace-nowrap">
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto pl-2 font-medium text-foreground tabular-nums">{value}</span>
    </div>
  )
}

export interface HBar { label: string; cents: number; striped?: boolean; warn?: boolean; selected?: boolean; onClick?(): void }

const ROW_PX = 24
const fillOf = (r: HBar) => (r.warn ? 'var(--destructive)' : 'var(--primary)')

/** Rótulo do eixo cortado com reticências para caber nos 100px em vez de quebrar linha. */
const cut = (v: string) => (v.length > 15 ? `${v.slice(0, 14)}…` : v)

/**
 * Barras horizontais com rótulo e valor. O desenho é do recharts; por baixo dele, um Button por linha com onClick
 * (linha inteira clicável, Tab entre linhas, aria-pressed) faz o clique e o destaque de hover/selecionado.
 */
export function HBars({ rows, format, ariaLabel }: { rows: HBar[]; format(v: number): string; ariaLabel: string }) {
  if (!rows.length) return <SemDados className="h-11" />
  const algumSelecionado = rows.some(r => r.selected)
  return (
    <div role="group" aria-label={ariaLabel} className="relative w-full" style={{ height: rows.length * ROW_PX }}>
      {rows.map((r, i) => {
        const texto = `${r.label}: ${format(r.cents)}`
        const linha = { className: cn('absolute inset-x-0 h-6 rounded-md', r.selected && 'bg-accent'), style: { top: i * ROW_PX }, 'aria-label': texto, title: texto }
        return r.onClick
          ? <Button key={r.label} variant="ghost" {...linha} className={cn(linha.className, 'p-0')} aria-pressed={!!r.selected} onClick={r.onClick} />
          : <div key={r.label} role="img" {...linha} />
      })}
      <ChartContainer config={{}} aria-hidden className="pointer-events-none absolute inset-0 aspect-auto">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <XAxis type="number" dataKey="cents" hide />
          <YAxis type="category" dataKey="label" width={100} interval={0} tickLine={false} axisLine={false} tickFormatter={cut} />
          <Bar dataKey="cents" barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {/* shortcut: `striped` vira opacidade menor em vez de hachura; ninguém usa hoje, trocar por <pattern> se voltar a usar */}
            {rows.map(r => <Cell key={r.label} fill={fillOf(r)} fillOpacity={algumSelecionado && !r.selected ? 0.5 : r.striped ? 0.4 : 1} />)}
            <LabelList dataKey="cents" position="right" className="fill-foreground" formatter={(v: unknown) => format(Number(v))} />
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}
