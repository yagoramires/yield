import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { type AssetSegment } from '../../db/repo'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { FII_SEGMENTS, segmentSlices } from '../resumoInvestimentos/build'
import type { ClassKey } from './build'

export const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--sav)', 'var(--s-duvida)', 'var(--pos)']
export const pctText = (p: number) => `${String(Math.round(p * 10) / 10).replace('.', ',')}%`

/** Sugestões do campo de segmento: os de FII e os que já existem nos ativos. */
export function SegmentOptions({ id, segments }: { id: string; segments: AssetSegment[] }) {
  const all = [...new Set([...FII_SEGMENTS, ...segments.map(s => s.segment).filter((s): s is string => !!s)])]
  return <datalist id={id}>{all.map(s => <option key={s} value={s} />)}</datalist>
}

/** Uma classe da bolsa repartida por segmento (hoje × meta) e quanto falta aportar em cada um para chegar na meta. */
export function Segmentos({ cls }: { cls: ClassKey }) {
  const { data, api, derived, reload } = useData()
  const { brl } = useHideValues()
  const [draft, setDraft] = useState<{ seg: string; pct: string }[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const targets = data.segmentTargets[cls] ?? {}
  const slices = segmentSlices(derived.portfolio, cls, data.segments, targets)
  if (!slices.length) return null
  const total = slices.reduce((s, x) => s + x.valueCents, 0)
  const named = slices.map(s => s.segment).filter((s): s is string => s !== null)
  const color = (s: string | null) => (s === null ? 'var(--muted-foreground)' : COLORS[named.indexOf(s) % COLORS.length])
  const hasTargets = slices.some(s => s.targetPct !== null)
  const targetSum = Object.values(targets).reduce((s, v) => s + v, 0)

  const edit = () => { setError(null); setDraft([...named.map(seg => ({ seg, pct: targets[seg] === undefined ? '' : String(targets[seg]).replace('.', ',') })), { seg: '', pct: '' }]) }
  // linha sem nome ou sem % é ignorada (apagar o % tira a meta)
  const parsed = (draft ?? []).filter(r => r.seg.trim() && r.pct.trim()).map(r => ({ seg: r.seg.trim(), pct: Number(r.pct.trim().replace(',', '.')) }))
  const draftSum = parsed.reduce((s, r) => s + (Number.isFinite(r.pct) ? r.pct : 0), 0)
  const save = async () => {
    if (parsed.some(r => !(r.pct > 0 && r.pct <= 100))) return setError('Cada meta é um número entre 0 e 100.')
    const next = { ...data.segmentTargets }
    if (parsed.length) next[cls] = Object.fromEntries(parsed.map(r => [r.seg, r.pct]))
    else delete next[cls]
    try { await api.repo.saveSegmentTargets(next); await reload(); setDraft(null) } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }
  const gapText = (gap: number | null) => (gap === null ? null : Math.abs(gap) <= total * 0.005 ? 'na meta' : gap > 0 ? `faltam ${brl(gap)}` : `${brl(-gap)} acima`)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Por segmento</h3>
        {!draft && <Button variant="ghost" size="xs" onClick={edit}>{hasTargets ? 'Editar metas' : 'Definir metas'}</Button>}
      </div>
      {draft ? (
        <div className="flex flex-col gap-2">
          <SegmentOptions id="seg-metas" segments={data.segments} />
          {draft.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input list="seg-metas" aria-label="Segmento" placeholder="novo segmento" value={r.seg} onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, seg: e.target.value } : x)))} />
              <Input className="w-20 text-right" inputMode="decimal" aria-label={`Meta de ${r.seg || 'novo segmento'} em %`} placeholder="—" value={r.pct} onChange={e => setDraft(draft.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)))} />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Soma das metas: <b className={cn(Math.abs(draftSum - 100) >= 0.05 && 'text-destructive')}>{pctText(draftSum)}</b>{Math.abs(draftSum - 100) >= 0.05 && ' (o ideal é fechar 100%)'}</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setDraft([...draft, { seg: '', pct: '' }])}><Plus />segmento</Button>
            <Button variant="outline" size="sm" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button size="sm" onClick={() => void save()}>Salvar metas</Button>
          </div>
        </div>
      ) : <>
        <StackedBar legend={false} segments={slices.map(s => ({ label: s.segment ?? 'Sem segmento', value: s.valueCents, color: color(s.segment) }))} />
        {hasTargets && <StackedBar legend={false} className="opacity-60" segments={slices.filter(s => s.targetPct).map(s => ({ label: s.segment!, value: s.targetPct!, color: color(s.segment) }))} />}
        <ul className="flex flex-col text-sm">
          {slices.map(s => (
            <li key={s.segment ?? '-'} className="flex items-center gap-2 border-b py-2 last:border-0">
              <span className="size-2 shrink-0 rounded-full" style={{ background: color(s.segment) }} />
              <span className="min-w-0 flex-1 truncate">{s.segment ?? 'Sem segmento'} <span className="text-xs text-muted-foreground">{pctText(s.pct * 100)}{s.targetPct !== null && ` · meta ${pctText(s.targetPct)}`}</span></span>
              {s.gapCents !== null && <span className={cn('text-xs', s.gapCents > total * 0.005 ? 'text-pos' : 'text-muted-foreground')}>{gapText(s.gapCents)}</span>}
              <Money cents={s.valueCents} className="w-28 text-right" />
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">{hasTargets ? `Metas somam ${pctText(targetSum)}. "Faltam" é quanto aportar para chegar na meta com o total de hoje; a segunda barra é a meta.` : 'Defina a % que quer em cada segmento para ver quanto falta aportar. O segmento de cada ativo fica no painel dele.'}</p>
      </>}
    </section>
  )
}
