import type { LinhaRV } from '../../domain/declaracao'
import { monthName } from '../../domain/text'
import { cn } from '@/lib/utils'
import { Money } from '@/components/Money'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function Tabela({ titulo, linhas, vazio }: { titulo: string; linhas: LinhaRV[]; vazio: string }) {
  return (
    <section>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      {linhas.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{vazio}</p> : (
        <div role="region" aria-label={titulo} tabIndex={0} className="mt-1 overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Resultado</TableHead><TableHead className="text-right">Prejuízo a compensar</TableHead><TableHead className="text-right">IR na fonte</TableHead><TableHead className="text-right">Imposto a pagar</TableHead><TableHead className="text-right">DARF pago</TableHead></TableRow></TableHeader>
            <TableBody>
              {linhas.map(l => (
                <TableRow key={l.month}>
                  <TableCell>{monthName(l.month)}</TableCell>
                  <TableCell className={cn('text-right', l.resultCents > 0 && 'text-pos', l.resultCents < 0 && 'text-destructive')}><Money plain cents={l.resultCents} sign={l.resultCents < 0 ? '−' : undefined} /></TableCell>
                  <TableCell className="text-right"><Money plain cents={Math.abs(l.lossInCents)} /></TableCell>
                  <TableCell className="text-right"><Money plain cents={l.irrfCents} /></TableCell>
                  <TableCell className="text-right"><Money plain cents={l.taxPayableCents} /></TableCell>
                  <TableCell className="text-right"><Money plain cents={l.darfPaidCents} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}

/** Ficha "Renda variável": só os meses com operação. */
export function RendaVariavel({ rv, year, darf }: { rv: { comum: LinhaRV[]; fii: LinhaRV[] }; year: number; darf: number }) {
  return (
    <div className="flex flex-col gap-5">
      <Tabela titulo="Operações comuns (ações, ETFs e BDRs)" linhas={rv.comum} vazio={`Nenhuma venda de ações, ETFs ou BDRs em ${year}.`} />
      <Tabela titulo="Fundos imobiliários" linhas={rv.fii} vazio={`Nenhuma venda de FII em ${year}.`} />
      <div className="flex items-baseline justify-between gap-4 border-t pt-3 text-sm"><span className="text-muted-foreground">DARF pago no ano</span><Money cents={darf} className="font-semibold" /></div>
      <p className="text-xs text-muted-foreground">Mesmos números do Mês a mês. O lucro isento (vendas de ações até R$ 20 mil no mês) aparece no resultado, mas se declara só em Rendimentos isentos, código 20. Day trade não é separado pelo yield.</p>
    </div>
  )
}
