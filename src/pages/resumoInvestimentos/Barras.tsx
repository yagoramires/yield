import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { SemDados, TipRow } from '../../ui/charts'

/** Barras empilhadas (shadcn Chart), uma por mês ou ano; valor negativo desce do zero. */
export function Barras({ series, labels, format, tickFormat, className, ariaLabel }: {
  series: { label: string; values: number[]; color: string }[]; labels: string[]; format(v: number): string; tickFormat(v: number): string; className?: string; ariaLabel: string
}) {
  if (!series.some(s => s.values.some(v => v !== 0))) return <SemDados className={className} />
  const data = labels.map((label, i) => ({ label, total: series.reduce((t, s) => t + s.values[i], 0), ...Object.fromEntries(series.map((s, k) => [`s${k}`, s.values[i]])) }))
  return (
    <ChartContainer config={{}} role="img" aria-label={ariaLabel} className={cn('aspect-auto w-full', className)}>
      <BarChart data={data} stackOffset="sign" margin={{ top: 8, right: 8, bottom: 0, left: 8 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} strokeDasharray="2 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={8} />
        <YAxis tickCount={3} tickFormatter={tickFormat} width="auto" tickLine={false} axisLine={false} />
        <ChartTooltip cursor={{ fillOpacity: 0.15 }} content={<ChartTooltipContent formatter={(v, name, item, i) => <div className="grid w-full gap-1.5">
          <TipRow color={item.color} label={String(name)} value={format(Number(v))} />
          {i === series.length - 1 && <div className="border-t pt-1.5"><TipRow label="total" value={format(item.payload.total)} /></div>}
        </div>} />} />
        <ReferenceLine y={0} stroke="var(--border)" />
        {series.map((s, k) => <Bar key={s.label} dataKey={`s${k}`} name={s.label} stackId="a" fill={s.color} maxBarSize={48} />)}
      </BarChart>
    </ChartContainer>
  )
}
