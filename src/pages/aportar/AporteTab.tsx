import { useState } from 'react'
import { Barra } from '@/components/Barra'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { sugerirAporte, type Elegibilidade } from '../../domain/aporte'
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
  sem_nota: 'sem nota',
  nota_baixa: 'nota zero ou menor',
  sem_cotacao: 'sem cotação',
}
const MOTIVO = {
  sem_posicao: (c: string) => `não alocado: defina um ativo em ${c}`,
  sem_elegivel: (c: string) => `não alocado: nenhum ativo elegível em ${c}`,
  sem_metas: () => 'não alocado: defina metas por classe',
}
const parte = (n: number) => n.toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Quanto colocar em cada classe e ativo com o aporte do mês. Nada é salvo. */
export function AporteTab({ onOpenCarteira, onOpenMetas }: { onOpenCarteira(ticker?: string): void; onOpenMetas(): void }) {
  const { data, derived } = useData()
  const { brl, hidden } = useHideValues()
  const [media] = useState(() => Math.round(aporteMedio(serieAportes({ ...data, exterior: comprasExterior(derived.portfolio).exterior }, monthOf(todayISO()), 13).total) / 100) * 100)
  const [digitado, setTexto] = useState<string | null>(null) // null: a média, que some com os valores ocultos
  const sugerido = media > 0 && !hidden
  const texto = digitado ?? (sugerido ? editCents(media) : '')
  const [amount, setAmount] = useState<Cents | null>(sugerido ? media : null) // já abre com a conta da média
  const [error, setError] = useState<string | null>(null)

  const sugestao = amount === null ? null : sugerirAporte(derived.portfolio, data.metasClasse, notasDaCarteira(derived.portfolio, data), amount)

  const calcular = () => {
    try { setAmount(validarAporte(texto)); setError(null) } catch (e) { setAmount(null); setError(errText(e)) }
  }

  const preco = (ticker: string) => derived.portfolio.rows.find(r => r.ticker === ticker)?.priceCents ?? 0
  const compras = (sugestao?.classes ?? []).filter(c => c.valorCents > 0).flatMap((c): { cls: string; ticker: string | null; cotas: number; cents: Cents }[] => c.ativos.length
    // só cotas inteiras: o que não fecha uma vai para a sobra
    ? c.ativos.flatMap(a => (a.cotas ? [{ cls: c.key, ticker: a.ticker, cotas: a.cotas, cents: a.cotas * preco(a.ticker) }] : []))
    // renda fixa, cripto e o resto não têm ativo sugerido: o valor é da classe
    : [{ cls: c.key, ticker: null, cotas: 0, cents: c.valorCents }])
  const sobra = (sugestao?.classes ?? []).reduce((t, c) => t + c.sobraCotasCents, 0)
  const fora = (sugestao?.classes ?? []).flatMap(c => c.ativos.filter(a => a.elegivel !== 'ok'))
  const maior = Math.max(0.0001, ...(sugestao?.classes ?? []).flatMap(c => [c.pctAtual, c.pctDepois])) * 1.12

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <Card>
        <form className="flex flex-wrap items-center gap-3" onSubmit={e => { e.preventDefault(); calcular() }}>
          <div className="min-w-0 flex-1 basis-44">
            <Label htmlFor="aporte-valor" className="font-semibold">Quanto você vai investir</Label>
            {sugerido && <p id="aporte-legenda" className="mt-0.5 text-xs text-muted-foreground">Média dos seus aportes em 12 meses</p>}
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>R$</span>
            <Input id="aporte-valor" className="w-42 pl-10 text-right font-semibold" inputMode="decimal" value={texto} onChange={e => setTexto(e.target.value)}
              aria-invalid={!!error} aria-describedby={[error && 'aporte-erro', sugerido && 'aporte-legenda'].filter(Boolean).join(' ') || undefined} />
          </div>
          <Button type="submit">Calcular</Button>
          {error && <p id="aporte-erro" className="w-full text-sm text-destructive" role="alert">{error}</p>}
        </form>
      </Card>

      {sugestao?.naoAlocado.map(n => (
        <div key={`${n.motivo}-${n.key}`} className="flex flex-wrap items-center gap-2 text-sm text-s-duvida">
          <p><b>{brl(n.cents)}</b> {MOTIVO[n.motivo](n.key ? classTitle(n.key) : '')}</p>
          {n.motivo === 'sem_metas' && <Button variant="outline" size="sm" onClick={onOpenMetas}>Definir metas</Button>}
        </div>
      ))}

      {(compras.length > 0 || sobra > 0) && (
        <Card className="gap-0 p-2.5 sm:p-3">
          <Table>
            <TableHeader><TableRow><TableHead>Ativo</TableHead><TableHead className="max-sm:hidden">Classe</TableHead><TableHead>Quanto</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
            <TableBody>
              {compras.map(a => (
                <TableRow key={a.ticker ?? a.cls}>
                  <TableCell>
                    <Button variant="link" size="sm" className="h-auto p-0 text-sm font-semibold text-foreground" onClick={() => onOpenCarteira(a.ticker ?? undefined)}>{a.ticker ?? classTitle(a.cls)}</Button>
                    <span className="block text-xs text-muted-foreground sm:hidden">{a.ticker && classTitle(a.cls)}</span>
                  </TableCell>
                  <TableCell className="max-sm:hidden"><Badge variant="secondary">{classTitle(a.cls)}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{a.ticker === null ? 'aplicação' : <>{qtyText(a.cotas)} {a.cotas === 1 ? 'cota' : 'cotas'}<span className="max-sm:hidden"> a {brl(preco(a.ticker))}</span></>}</TableCell>
                  <TableCell className="text-right font-semibold"><Money cents={a.cents} plain /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {sobra > 0 && <p className="flex justify-between gap-4 border-t px-3 py-2.5 text-sm text-muted-foreground"><span>Sobra, não fecha uma cota</span><Money cents={sobra} plain className="font-semibold" /></p>}
        </Card>
      )}

      {sugestao && sugestao.classes.length > 0 && (
        <Card className="gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Como a carteira fica</h2>
            <span className="text-xs text-muted-foreground">o traço é hoje</span>
          </div>
          <ul className="divide-y">
            {sugestao.classes.map(c => (
              <li key={c.key} className="flex flex-col gap-2.5 py-3.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                  <b className="font-semibold">{classTitle(c.key)}{c.porCusto && <span className="ml-2 text-xs font-normal text-s-duvida">valor pelo custo: sem cotação</span>}</b>
                  <span className="text-xs text-muted-foreground" title={`${brl(c.atualCents)} para ${brl(c.depoisCents)}`}>{c.valorCents > 0 && <>+{brl(c.valorCents)}, </>}{parte(c.pctAtual)} para <b className="font-semibold text-foreground">{parte(c.pctDepois)}</b></span>
                </span>
                <Barra real={c.pctDepois} plan={maior} mark={(c.pctAtual / maior) * 100} boa label={`${classTitle(c.key)}: ${parte(c.pctAtual)} para ${parte(c.pctDepois)}`} style={{ '--barra': classVar(c.key) } as React.CSSProperties} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {fora.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Fora da sugestão: {fora.map((a, i) => <span key={a.ticker}>{i > 0 && ', '}<Button variant="link" size="xs" className="h-auto p-0 text-xs" onClick={() => onOpenCarteira(a.ticker)}>{a.ticker}</Button> ({FORA[a.elegivel as Exclude<Elegibilidade, 'ok'>]})</span>)}.
        </p>
      )}
    </div>
  )
}
