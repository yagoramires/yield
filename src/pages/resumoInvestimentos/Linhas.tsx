import { ReferenceLine, Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { SemDados, TipRow, temSerie } from '../../ui/charts'

export type Linha = { label: string; values: (number | null)[]; color: string; dashed?: boolean; area?: boolean }

/** Gráfico de linhas (shadcn Chart); `null` abre um buraco na linha. `ticks` são os índices com rótulo no eixo x. */
export function Linhas({ series, labels, ticks, format, tickFormat = format, className, ariaLabel }: {
  series: Linha[]; labels: string[]; ticks: number[]; format(v: number): string; tickFormat?(v: number): string; className?: string; ariaLabel: string
}) {
  if (!series.some(s => temSerie(s.values))) return <SemDados className={className} />
  const data = labels.map((label, i) => ({ label, ...Object.fromEntries(series.map((s, k) => [`s${k}`, s.values[i]])) }))

  return (
    <ChartContainer config={{}} role="img" aria-label={ariaLabel} className={cn('aspect-auto w-full', className)}>
      <ComposedChart data={data} margin={{ top: 8, right: 20, bottom: 0, left: 20 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey="label" ticks={ticks.map(i => labels[i])} interval={0} tickLine={false} axisLine={false} />
        <YAxis domain={['auto', 'auto']} tickCount={3} tickFormatter={tickFormat} width="auto" tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent formatter={(v, name, item) => v == null ? null : <TipRow color={item.color} label={String(name)} value={format(Number(v))} />} />} />
        {series.some(s => s.values.some(v => v !== null && v < 0)) && <ReferenceLine y={0} stroke="var(--border)" />}
        {series.map((s, k) => {
          const linha = { dataKey: `s${k}`, name: s.label, stroke: s.color, strokeWidth: s.dashed ? 1.5 : 2, strokeDasharray: s.dashed ? '4 4' : undefined, dot: false, type: 'linear' as const }
          return s.area ? <Area key={s.label} {...linha} fill={s.color} fillOpacity={0.12} /> : <Line key={s.label} {...linha} />
        })}
      </ComposedChart>
    </ChartContainer>
  )
}

/** Legenda das linhas (tracinho cheio ou pontilhado). */
export function Legenda({ series }: { series: Pick<Linha, 'label' | 'color' | 'dashed'>[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {series.map(s => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className="w-3.5 border-t-2" style={{ borderColor: s.color, borderTopStyle: s.dashed ? 'dashed' : 'solid' }} />{s.label}
        </span>
      ))}
    </div>
  )
}
