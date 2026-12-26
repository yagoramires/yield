import { Area, AreaChart, ReferenceDot, XAxis, YAxis } from 'recharts'
import { ChartContainer } from '@/components/ui/chart'
import { SemDados, temSerie } from '@/ui/charts'

/** Linha pequena dos últimos meses, com um ponto em `at` (padrão: o último). */
export function Sparkline({ values, at = values.length - 1, color = 'var(--muted-foreground)' }: { values: number[]; at?: number; color?: string }) {
  if (!temSerie(values)) return <SemDados className="h-11" />
  const data = values.map((v, i) => ({ i, v }))
  return (
    <ChartContainer config={{}} className="aspect-auto h-11 w-full" aria-hidden>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} accessibilityLayer={false}>
        <XAxis dataKey="i" type="number" domain={['dataMin', 'dataMax']} hide />
        <YAxis domain={['dataMin', 'dataMax']} hide />
        <Area dataKey="v" type="linear" stroke={color} strokeWidth={1.5} fill={color} fillOpacity={0.1} isAnimationActive={false} />
        {data[at] && <ReferenceDot x={at} y={data[at].v} r={3.5} fill="var(--primary)" stroke="none" />}
      </AreaChart>
    </ChartContainer>
  )
}
