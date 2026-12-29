import { ReferenceDot, ReferenceLine, Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { SemDados, TipRow, temSerie } from '../../ui/charts'

export type Linha = { label: string; values: (number | null)[]; color: string; dashed?: boolean; area?: boolean }

/** Gráfico de linhas (shadcn Chart); `null` abre um buraco na linha. `ticks` são os índices com rótulo no eixo x. */
export function Linhas({ series, labels, ticks, format, tickFormat = format, className, ariaLabel }: {
  series: Linha[]; labels: string[]; ticks: number[]; format(v: number): string; tickFormat?(v: number): string; className?: string; ariaLabel: string
}) {
  if (!series.some(s => temSerie(s.values))) return <SemDados className={className} />
  const anchor = (i: number) => (i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle')
  // o ponto de hoje, no fim da linha principal
  const fim = series.findIndex(s => s.area), ultimo = fim < 0 ? -1 : series[fim].values.reduce<number>((u, v, i) => (v === null ? u : i), -1)
  const data = labels.map((label, i) => ({ label, ...Object.fromEntries(series.map((s, k) => [`s${k}`, s.values[i]])) }))

  return (
    <ChartContainer config={{}} role="img" aria-label={ariaLabel} className={cn('aspect-auto w-full', className)}>
      <ComposedChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" ticks={ticks.map(i => labels[i])} interval={0} tickLine={false} axisLine={false}
          tick={({ x, y, payload }) => <text x={x} y={Number(y) + 10} textAnchor={anchor(labels.indexOf(payload.value))} className="fill-muted-foreground">{payload.value}</text>} />
        <YAxis domain={['auto', 'auto']} tickCount={5} tickFormatter={tickFormat} width="auto" tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent formatter={(v, name, item) => v == null ? null : <TipRow color={item.color} label={String(name)} value={format(Number(v))} />} />} />
        {series.some(s => s.values.some(v => v !== null && v < 0)) && <ReferenceLine y={0} stroke="var(--border)" />}
        {series.map((s, k) => {
          const linha = { dataKey: `s${k}`, name: s.label, stroke: s.color, strokeWidth: s.dashed ? 1.5 : 2, strokeDasharray: s.dashed ? '4 4' : undefined, dot: false, type: 'linear' as const }
          return s.area ? <Area key={s.label} {...linha} fill={s.color} fillOpacity={0.1} /> : <Line key={s.label} {...linha} />
        })}
        {ultimo >= 0 && <ReferenceDot x={labels[ultimo]} y={series[fim].values[ultimo]!} r={5} fill={series[fim].color} stroke="var(--background)" strokeWidth={2} ifOverflow="visible" />}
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
          <span className="w-4 border-t-2" style={{ borderColor: s.color, borderTopStyle: s.dashed ? 'dashed' : 'solid' }} />{s.label}
        </span>
      ))}
    </div>
  )
}
