import { Building2, Sprout } from 'lucide-react'
import type { ReactNode } from 'react'
import { RENDIMENTO_LABEL, type LinhaRendimento, type LinhaRV, type Rendimento } from '../../domain/declaracao'
import { editCents, formatCents } from '../../domain/money'
import { CopyButton } from './Copy'
import { ico, TINT } from '../../ui/palette'
import { monthName } from '../../domain/text'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const MUTED = 'text-xs text-muted-foreground'
const ROW = 'flex items-center gap-3 border-t px-4 py-2.5 first:border-t-0'
const ICON = 'inline-grid size-[30px] shrink-0 place-items-center rounded-full text-(--ico) bg-[color-mix(in_srgb,var(--ico)_13%,transparent)] light:text-[color-mix(in_oklab,var(--ico)_58%,#000)] light:bg-[color-mix(in_srgb,var(--ico)_18%,transparent)]'
const H = ({ children }: { children: ReactNode }) => <h2 className="text-sm font-semibold text-foreground">{children}</h2>

function Bloco({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground"><span className="min-w-0">{titulo}</span>{extra && <span className="shrink-0 font-mono tabular-nums">{extra}</span>}</div>
      {children}
    </Card>
  )
}

function Grupo({ titulo, linhas }: { titulo: string; linhas: Rendimento[] }) {
  if (!linhas.length) return null
  return (
    <Bloco titulo={titulo} extra={`R$ ${formatCents(linhas.reduce((s, r) => s + r.cents, 0))}`}>
      {linhas.map(r => (
        <div key={r.payerKey} className={cn(ROW, 'flex-wrap sm:flex-nowrap')}>
          <span className={ICON} style={ico(TINT.azul)} aria-hidden><Building2 size={14} /></span>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className={cn('truncate text-sm font-semibold text-foreground', !r.name && 'text-s-duvida')}>{r.name ?? 'CNPJ não cadastrado'}</div>
            <div className="truncate text-xs text-muted-foreground">{r.cnpj && <span>{r.cnpj}</span>}<span>{r.cnpj ? ' · ' : ''}{r.tickers.join(', ')}</span></div>
          </div>
          <div className="font-mono text-sm tabular-nums text-foreground">{formatCents(r.cents)}</div>
          {r.cnpj && <CopyButton text={r.cnpj} label="CNPJ" what={`CNPJ de ${r.name}`} small />}
          <CopyButton text={editCents(r.cents)} label="Valor" what={`valor de ${r.name ?? r.payerKey}`} small />
        </div>
      ))}
    </Bloco>
  )
}

export function Rendimentos({ rendimentos, isento20 }: { rendimentos: Rendimento[]; isento20: number }) {
  const of = (l: LinhaRendimento) => rendimentos.filter(r => r.linha === l)
  const vazio = !rendimentos.length && !isento20
  if (vazio) return <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">Nenhum provento nem lucro isento neste ano.</div>
  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
      <div className="flex h-full min-w-0 flex-col gap-3">
        <H>Rendimentos isentos e não tributáveis</H>
        <Grupo titulo={`Isentos · ${RENDIMENTO_LABEL['09']}`} linhas={of('09')} />
        <Grupo titulo={`Isentos · ${RENDIMENTO_LABEL['99']}`} linhas={of('99')} />
        <Grupo titulo={`Isentos · ${RENDIMENTO_LABEL['12']}`} linhas={of('12')} />
        {isento20 > 0 && (
          <Bloco titulo="Isentos · 20 – Ganhos líquidos em ações (vendas até R$ 20 mil no mês)">
            <div className={ROW}>
              <span className={cn(ICON, 'bg-primary/15 text-primary')} aria-hidden><Sprout size={14} /></span>
              <div className="flex min-w-0 flex-1 flex-col"><div className="text-sm font-semibold text-foreground">Lucro isento no ano</div><div className={MUTED}>soma dos meses em que as vendas de ações ficaram até R$ 20 mil</div></div>
              <div className="font-mono text-sm tabular-nums text-foreground">{formatCents(isento20)}</div>
              <CopyButton text={editCents(isento20)} label="Valor" what="lucro isento" small />
            </div>
          </Bloco>
        )}
      </div>
      <div className="flex h-full min-w-0 flex-col gap-3">
        <H>Rendimentos sujeitos à tributação exclusiva</H>
        {of('10').length || of('06').length ? <>
          <Grupo titulo={`Exclusiva · ${RENDIMENTO_LABEL['10']}`} linhas={of('10')} />
          <Grupo titulo={`Exclusiva · ${RENDIMENTO_LABEL['06']}`} linhas={of('06')} />
        </> : <p className={MUTED}>Nenhum JCP nem juros de renda fixa neste ano.</p>}
        {(of('06').length > 0 || of('12').length > 0) && <p className={MUTED}>
          Juros de renda fixa como a Movimentação da B3 lista, somados por emissor. Confira no informe de rendimentos de cada instituição o valor e o CNPJ da fonte pagadora;
          ganho em resgate ou venda também entra nessas linhas e o yield não calcula. Confira no programa da Receita.
        </p>}
        {of('bdr').length > 0 && <>
          <H>Rendimentos tributáveis do exterior</H>
          <Grupo titulo={RENDIMENTO_LABEL.bdr} linhas={of('bdr')} />
          <p className={MUTED}>Dividendo de BDR não é isento: entra como rendimento recebido do exterior (carnê-leão no mês do pagamento ou ajuste anual). Confira a ficha no programa da Receita.</p>
        </>}
      </div>
    </div>
  )
}

function Tabela({ titulo, linhas, vazio }: { titulo: string; linhas: LinhaRV[]; vazio: string }) {
  return (
    <Bloco titulo={titulo} extra="só meses com operação">
      {linhas.length === 0 ? <div className={cn(ROW, MUTED)}>{vazio}</div> : (
        <div role="region" aria-label={titulo} tabIndex={0}>
          <Table className="min-w-[640px] text-sm">
            <TableHeader><TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Resultado</TableHead><TableHead className="text-right">Prejuízo a compensar</TableHead><TableHead className="text-right">IR na fonte</TableHead><TableHead className="text-right">Imposto a pagar</TableHead><TableHead className="text-right">DARF pago</TableHead></TableRow></TableHeader>
            <TableBody className="font-mono tabular-nums">
              {linhas.map(l => (
                <TableRow key={l.month}>
                  <TableCell className="font-sans">{monthName(l.month)}</TableCell>
                  <TableCell className={cn('text-right', l.resultCents > 0 && 'text-pos', l.resultCents < 0 && 'text-destructive')}>{l.resultCents < 0 ? '−' : ''}{formatCents(Math.abs(l.resultCents))}</TableCell>
                  <TableCell className="text-right">{formatCents(Math.abs(l.lossInCents))}</TableCell>
                  <TableCell className="text-right">{formatCents(l.irrfCents)}</TableCell>
                  <TableCell className="text-right">{formatCents(l.taxPayableCents)}</TableCell>
                  <TableCell className="text-right">{formatCents(l.darfPaidCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Bloco>
  )
}

export function RendaVariavel({ rv, year }: { rv: { comum: LinhaRV[]; fii: LinhaRV[] }; year: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Tabela titulo="Operações comuns (ações, ETFs e BDRs)" linhas={rv.comum} vazio={`Nenhuma venda de ações, ETFs ou BDRs em ${year}.`} />
      <Tabela titulo="Fundos imobiliários" linhas={rv.fii} vazio={`Nenhuma venda de FII em ${year}.`} />
      <p className={MUTED}>Mesmos números da tela Imposto. Day trade não é separado pelo yield.</p>
    </div>
  )
}
