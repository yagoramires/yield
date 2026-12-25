import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMobile } from '@/hooks/use-mobile'
import { sugerirAporte, type Elegibilidade, type SugestaoAtivo, type SugestaoClasse } from '../../domain/aporte'
import { editCents, monthOf } from '../../domain/money'
import { aporteMedio } from '../../domain/projecao'
import { errText } from '../../domain/text'
import type { Cents } from '../../domain/types'
import { todayISO, useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { classTitle, classVar } from '../carteira/build'
import { qtyText } from '../carteira/fmt'
import { comprasExterior, serieAportes } from '../resumoInvestimentos/build'
import { notasDaCarteira, validarAporte } from './build'

const FORA: Record<Exclude<Elegibilidade, 'ok'>, string> = {
  sem_nota: 'sem nota: fora da sugestão',
  nota_baixa: 'nota ≤ 0: fora da sugestão',
  sem_cotacao: 'sem cotação: fora da sugestão',
}
const MOTIVO = {
  sem_posicao: (c: string) => `não alocado: defina um ativo em ${c}`,
  sem_elegivel: (c: string) => `não alocado: nenhum ativo elegível em ${c}`,
  sem_metas: () => 'não alocado: defina metas por classe',
}
const parte = (n: number) => n.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

/** Quanto colocar em cada classe e ativo com o aporte do mês. Nada é salvo. */
export function AporteTab({ onOpenCarteira, onOpenMetas }: { onOpenCarteira(ticker?: string): void; onOpenMetas(): void }) {
  const { data, derived } = useData()
  const { brl, hidden } = useHideValues()
  const [media] = useState(() => Math.round(aporteMedio(serieAportes({ ...data, exterior: comprasExterior(derived.portfolio).exterior }, monthOf(todayISO()), 13).total) / 100) * 100)
  const [digitado, setTexto] = useState<string | null>(null) // null: a média, que some com os valores ocultos
  const sugerido = media > 0 && !hidden
  const texto = digitado ?? (sugerido ? editCents(media) : '')
  const [amount, setAmount] = useState<Cents | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sugestao = amount === null ? null : sugerirAporte(derived.portfolio, data.metasClasse, notasDaCarteira(derived.portfolio, data), amount)

  const calcular = () => {
    try { setAmount(validarAporte(texto)); setError(null) } catch (e) { setAmount(null); setError(errText(e)) }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-2 p-5">
        <Label htmlFor="aporte-valor">Valor do aporte</Label>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); calcular() }}>
          <Input id="aporte-valor" className="max-w-48" inputMode="decimal" value={texto} onChange={e => setTexto(e.target.value)}
            aria-invalid={!!error} aria-describedby={[error && 'aporte-erro', sugerido && 'aporte-legenda'].filter(Boolean).join(' ') || undefined} />
          <Button type="submit">Calcular</Button>
        </form>
        {error && <p id="aporte-erro" className="text-sm text-destructive" role="alert">{error}</p>}
        {sugerido && <p id="aporte-legenda" className="text-xs text-muted-foreground">média dos seus aportes em 12 meses</p>}
      </Card>

      {sugestao?.naoAlocado.map(n => (
        <div key={`${n.motivo}-${n.key}`} className="flex flex-wrap items-center gap-2 text-sm text-s-duvida">
          <p><b>{brl(n.cents)}</b> {MOTIVO[n.motivo](n.key ? classTitle(n.key) : '')}</p>
          {n.motivo === 'sem_metas' && <Button variant="outline" size="sm" onClick={onOpenMetas}>Definir metas</Button>}
        </div>
      ))}

      {sugestao?.classes.map(c => <Classe key={c.key} c={c} onOpenCarteira={onOpenCarteira} />)}
    </div>
  )
}

function Classe({ c, onOpenCarteira }: { c: SugestaoClasse; onOpenCarteira(ticker: string): void }) {
  const { brl } = useHideValues()
  const isMobile = useIsMobile()
  const ticker = (a: SugestaoAtivo) => <Button variant="link" size="sm" className="h-auto p-0 font-mono" onClick={() => onOpenCarteira(a.ticker)}>{a.ticker}</Button>
  const fora = (a: SugestaoAtivo) => a.elegivel !== 'ok' && <Badge variant="outline">{FORA[a.elegivel]}</Badge>
  const cotas = (a: SugestaoAtivo) => (a.cotas === null ? '—' : qtyText(a.cotas))

  return (
    <Card className="gap-2 p-5">
      <div className="flex items-center gap-2">
        <span className="size-2 shrink-0 rounded-full" style={{ background: classVar(c.key) }} aria-hidden />
        <b className="flex-1 text-foreground">{classTitle(c.key)}</b>
        <b className="font-mono text-foreground">{brl(c.valorCents)}</b>
      </div>
      <p className="text-sm text-muted-foreground">{brl(c.atualCents)} → {brl(c.depoisCents)} · {parte(c.pctAtual)} → {parte(c.pctDepois)}</p>
      {c.porCusto && <p className="text-xs text-s-duvida">valor pelo custo: sem cotação</p>}

      {c.ativos.length > 0 && (
        <Collapsible defaultOpen>
          <CollapsibleTrigger asChild><Button variant="ghost" size="sm">Ativos ({c.ativos.length})</Button></CollapsibleTrigger>
          <CollapsibleContent>
            {isMobile ? c.ativos.map(a => (
              <div key={a.ticker} className="flex flex-col gap-1 border-t py-2 text-sm">
                <div className="flex items-center justify-between gap-2">{ticker(a)}<span className="font-mono">{brl(a.valorCents)}</span></div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground"><span>cotas: {cotas(a)}</span>{fora(a)}</div>
              </div>
            )) : (
              <Table>
                <TableHeader><TableRow><TableHead>Ativo</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Cotas</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {c.ativos.map(a => (
                    <TableRow key={a.ticker}>
                      <TableCell>{ticker(a)}</TableCell>
                      <TableCell className="text-right font-mono">{brl(a.valorCents)}</TableCell>
                      <TableCell className="text-right font-mono">{cotas(a)}</TableCell>
                      <TableCell className="text-right">{fora(a)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CollapsibleContent>
        </Collapsible>
      )}
      {c.sobraCotasCents > 0 && <p className="text-xs text-muted-foreground">sobra na classe: {brl(c.sobraCotasCents)}</p>}
    </Card>
  )
}
