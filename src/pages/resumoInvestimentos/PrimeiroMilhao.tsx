import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { addMonths, editCents, monthOf } from '../../domain/money'
import { aporteMedio, projecao } from '../../domain/projecao'
import { errText, monthName } from '../../domain/text'
import type { Cents } from '../../domain/types'
import { parseDecimal } from '../../import/parse'
import { todayISO, useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { useViewMode } from '../../ui/mode'
import { parseMoney } from '../notas/build'
import { Linhas } from './Linhas'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const prazo = (meses: number) => [
  meses >= 12 && plural(Math.floor(meses / 12), 'ano', 'anos'),
  meses % 12 > 0 && plural(meses % 12, 'mês', 'meses'),
].filter(Boolean).join(' e ')

/** Quanto falta para a meta no ritmo atual. `aportes` é o acumulado mensal do que saiu do bolso. */
export function PrimeiroMilhao({ patrimonioCents, aportes }: { patrimonioCents: Cents; aportes: Cents[] }) {
  const { data, api, reload } = useData()
  const { brl, short } = useHideValues()
  const simples = useViewMode() === 'simples'
  const [aporteText, setAporteText] = useState<string | null>(null) // null: a média; vale só nesta visita
  const [form, setForm] = useState({ taxa: '', meta: '' })
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { metaCents, taxaAnual } = data.projecao
  const media = aporteMedio(aportes)
  let ajustado: Cents | null = null, aporteError: string | null = null
  if (!simples && aporteText !== null) {
    try { ajustado = parseMoney(aporteText, 'Aporte', false) } catch (e) { aporteError = errText(e) }
  }
  const aporteCents = ajustado ?? media
  const { resultado, serie } = projecao({ inicialCents: patrimonioCents, aporteCents, taxaAnual, metaCents })

  const chegada = resultado.tipo === 'chega' ? addMonths(monthOf(todayISO()), resultado.meses) : null
  const labels = serie.map(p => (p.ano === 0 ? 'hoje' : plural(p.ano, 'ano', 'anos')))
  const ultimo = serie.length - 1
  const ticks = [...new Set([0, Math.round(ultimo / 2), ultimo])]

  const openChange = (next: boolean) => {
    if (next) { setForm({ taxa: String(+(taxaAnual * 100).toFixed(2)).replace('.', ','), meta: editCents(metaCents) }); setError(null) }
    setOpen(next)
  }
  const save = async (ev: FormEvent) => {
    ev.preventDefault()
    setError(null)
    try {
      await api.repo.saveProjecaoConfig({ taxaAnual: parseDecimal(form.taxa) / 100, metaCents: parseMoney(form.meta, 'Meta') })
      await reload()
      setOpen(false)
    } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }

  return (
    <Card className="mt-4 gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Primeiro milhão</h2>
        {!simples && <Popover open={open} onOpenChange={openChange}>
          <PopoverTrigger asChild><Button variant="outline" size="sm">Ajustar</Button></PopoverTrigger>
          <PopoverContent align="end" className="flex w-72 flex-col gap-3">
            <form className="flex flex-col gap-2" onSubmit={ev => void save(ev)}>
              <Label htmlFor="pm-taxa">Taxa (% ao ano)</Label>
              <Input id="pm-taxa" inputMode="decimal" value={form.taxa} onChange={e => setForm({ ...form, taxa: e.target.value })} />
              <Label htmlFor="pm-meta">Meta (R$)</Label>
              <Input id="pm-meta" inputMode="decimal" value={form.meta} onChange={e => setForm({ ...form, meta: e.target.value })} />
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <Button type="submit" size="sm">Salvar</Button>
            </form>
            <div className="flex flex-col gap-2 border-t pt-3">
              <Label htmlFor="pm-aporte">Aporte por mês (R$), só nesta visita</Label>
              <Input id="pm-aporte" inputMode="decimal" value={aporteText ?? editCents(media)} onChange={e => setAporteText(e.target.value)} />
              {aporteError && <p role="alert" className="text-xs text-destructive">{aporteError}</p>}
              <Button type="button" variant="ghost" size="sm" disabled={aporteText === null} onClick={() => setAporteText(null)}>voltar à média</Button>
            </div>
          </PopoverContent>
        </Popover>}
      </div>
      <p className="text-sm">
        {resultado.tipo === 'atingida' && `Você já passou de ${brl(metaCents)}.`}
        {resultado.tipo === 'chega' && <>Nesse ritmo você chega em {brl(metaCents)} em <b>{prazo(resultado.meses)}</b> ({monthName(chegada!).toLowerCase()}/{chegada!.slice(0, 4)}).</>}
        {resultado.tipo === 'limite' && 'Mais de 100 anos nesse ritmo.'}
        {resultado.tipo === 'nunca' && 'Sem aporte nem rendimento, não chega.'}
      </p>
      {!simples && (
        <p className="text-xs text-muted-foreground">
          Aporte de {brl(aporteCents)} por mês ({ajustado === null ? 'estimado pela bolsa e renda fixa' : 'ajustado só agora'}), a {(taxaAnual * 100).toLocaleString('pt-BR')}% ao ano.
        </p>
      )}
      {serie.length > 1 && <Linhas className="h-40" series={[{ label: 'projeção', values: serie.map(p => p.cents), color: 'var(--primary)', area: true }]}
        labels={labels} ticks={ticks} format={brl} tickFormat={short} ariaLabel={`Projeção de ${brl(serie[0].cents)} até ${brl(serie[ultimo].cents)} em ${labels[ultimo]}`} />}
      <p className="text-xs text-muted-foreground">valores sem descontar inflação</p>
    </Card>
  )
}
