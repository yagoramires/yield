import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { proxyFetch } from '../../cloud/functions'
import { addMonths, editCents, monthOf } from '../../domain/money'
import { aporteMedio, inflacaoAnual, projecao, taxaReal } from '../../domain/projecao'
import { errText, monthName } from '../../domain/text'
import type { Cents } from '../../domain/types'
import { parseDecimal } from '../../import/parse'
import { fetchIpca } from '../../quotes/historico'
import { todayISO, useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { useViewMode } from '../../ui/mode'
import { useDescontarInflacao } from '../../ui/prefs'
import { parseMoney } from '../notas/build'

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const prazo = (meses: number) => [
  meses >= 12 && plural(Math.floor(meses / 12), 'ano', 'anos'),
  meses % 12 > 0 && plural(meses % 12, 'mês', 'meses'),
].filter(Boolean).join(' e ')

const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

const ANOS_IPCA = 10
let ipcaCache: Promise<number> | null = null // uma busca por sessão; se falhar, tenta de novo ao ligar
const loadIpca = () => ipcaCache ??= (async () => {
  const mes = monthOf(todayISO())
  const v = inflacaoAnual([...(await fetchIpca(addMonths(mes, -12 * ANOS_IPCA), mes, proxyFetch)).values()].slice(-12 * ANOS_IPCA))
  if (v === null) throw new Error('o Banco Central não mandou o IPCA')
  return v
})().catch(e => { ipcaCache = null; throw e })

/** IPCA médio ao ano dos últimos 10 anos, buscado só com o toggle ligado. */
function useIpca(on: boolean): { ipca: number | null; error: string | null } {
  const [r, setR] = useState<{ ipca: number | null; error: string | null }>({ ipca: null, error: null })
  useEffect(() => {
    if (!on) return
    let alive = true
    loadIpca().then(ipca => alive && setR({ ipca, error: null }), e => alive && setR({ ipca: null, error: errText(e) }))
    return () => { alive = false }
  }, [on])
  return on ? r : { ipca: null, error: null }
}

/** Quanto falta para a meta no ritmo atual. `aportes` é o acumulado mensal do investido (compras menos vendas). */
export function PrimeiroMilhao({ patrimonioCents, aportes }: { patrimonioCents: Cents; aportes: Cents[] }) {
  const { data, api, reload } = useData()
  const { brl, short } = useHideValues()
  const simples = useViewMode() === 'simples'
  const [aporteText, setAporteText] = useState<string | null>(null) // null: a média; vale só nesta visita
  const [form, setForm] = useState({ taxa: '', meta: '' })
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { metaCents, taxaAnual } = data.projecao
  const [descontar, setDescontar] = useDescontarInflacao()
  const { ipca, error: ipcaError } = useIpca(descontar)
  const carregando = descontar && ipca === null && !ipcaError // sem o IPCA, os prazos seriam os de sem descontar
  const media = aporteMedio(aportes)
  let ajustado: Cents | null = null, aporteError: string | null = null
  if (!simples && aporteText !== null) {
    try { ajustado = parseMoney(aporteText, 'Aporte', false) } catch (e) { aporteError = errText(e) }
  }
  const aporteCents = ajustado ?? media
  const projetar = (meta: Cents) => projecao({ inicialCents: patrimonioCents, aporteCents, taxaAnual: ipca === null ? taxaAnual : taxaReal(taxaAnual, ipca), metaCents: meta })
  const { resultado } = projetar(metaCents)

  const chegada = resultado.tipo === 'chega' ? addMonths(monthOf(todayISO()), resultado.meses) : null
  // um quarto da meta por vez: quando chega em cada um, no mesmo ritmo
  const marcos = [0.25, 0.5, 0.75, 1].map(f => { const cents = Math.round(metaCents * f); return { cents, r: projetar(cents).resultado } })
  const feito = Math.min(1, patrimonioCents / metaCents)
  const mesAno = (meses: number) => { const m = addMonths(monthOf(todayISO()), meses); return `${monthName(m).slice(0, 3).toLowerCase()}/${m.slice(0, 4)}` }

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
    <Card className="gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Primeiro milhão</h2>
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
        {carregando && resultado.tipo !== 'atingida' ? <Skeleton className="h-5 w-4/5" /> : <>
        {resultado.tipo === 'chega' && <>Nesse ritmo você chega em {brl(metaCents)}{ipca !== null && ' em dinheiro de hoje'} em <b>{prazo(resultado.meses)}</b> ({monthName(chegada!).toLowerCase()}/{chegada!.slice(0, 4)}).</>}
        {resultado.tipo === 'limite' && 'Mais de 100 anos nesse ritmo.'}
        {resultado.tipo === 'nunca' && 'Sem aporte nem rendimento, não chega.'}
        </>}
      </p>
      {!simples && (
        <p className="text-xs text-muted-foreground">
          Aporte de {brl(aporteCents)} por mês ({ajustado === null ? 'estimado pela bolsa e renda fixa' : 'ajustado só agora'}), a {pct(taxaAnual)} ao ano{ipca !== null && <> ({pct(taxaReal(taxaAnual, ipca))} acima da inflação)</>}.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <Progress value={feito * 100} className="h-2" aria-label={`${Math.floor(feito * 100)}% do caminho até ${brl(metaCents)}`} />
        <ul className="grid grid-cols-4 text-right text-xs">
          {marcos.map(m => (
            <li key={m.cents} className="flex flex-col border-r pr-1.5 last:border-0 last:pr-0">
              <span className={cn('font-medium', m.r.tipo === 'atingida' && 'text-primary')}>{short(m.cents)}</span>
              <span className="text-muted-foreground">{m.r.tipo === 'atingida' ? 'já passou' : carregando ? <Skeleton className="my-0.5 ml-auto h-3 w-12" /> : m.r.tipo === 'chega' ? mesAno(m.r.meses) : '—'}</span>
            </li>
          ))}
        </ul>
      </div>
      <Label className="flex items-center gap-2 text-xs font-normal"><Switch checked={descontar} onCheckedChange={setDescontar} />Descontar a inflação</Label>
      {ipcaError ? <p role="alert" className="text-xs text-destructive">Não foi possível buscar a inflação: {ipcaError}. Os valores estão sem descontar.</p> : (
        <p className="text-xs text-muted-foreground">
          {ipca !== null ? `Valores em dinheiro de hoje, com IPCA de ${pct(ipca)} ao ano (média dos últimos ${ANOS_IPCA} anos) e o aporte subindo junto com a inflação.`
            : carregando ? <><span role="status" className="sr-only">Buscando o IPCA no Banco Central…</span><Skeleton className="my-1 h-3 w-full" /></> : 'Valores sem descontar a inflação.'}
        </p>
      )}
    </Card>
  )
}
