import { Info } from 'lucide-react'
import { useState } from 'react'
import { LOCALIZACAO } from '../../domain/declaracao'
import { formatBRL } from '../../domain/money'
import { CopiarPrograma } from './Copy'
import { AnoNav, CadastroDaDeclaracao, FichasProntas, PendenciaCnpj, useDeclaracao } from './useDeclaracao'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { PageHeader } from '@/components/PageHeader'

/**
 * Pré-declaração do modo simples. `embedded`: dentro de "Imposto de Renda", que já tem o título da tela.
 * `onProgresso` recebe o % pronto (a aba mostra). A tela é o passo a passo na ordem das fichas do programa; o cadastro de CNPJs abre ao lado.
 */
export function DeclaracaoSimples({ embedded = false, onProgresso }: { embedded?: boolean; onProgresso?: (pct: number) => void }) {
  const d = useDeclaracao(onProgresso)
  const { year, error, pend, pendCount, pct, pronto, totalItens, total, totalPrev, darf } = d
  const [cadOpen, setCadOpen] = useState(false)
  const yearNav = <AnoNav d={d} />

  const info = (
    <TooltipProvider><Tooltip>
      <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="O que entra na pré-declaração"><Info aria-hidden /></Button></TooltipTrigger>
      <TooltipContent className="max-w-80 text-xs">
        Entra: ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 e os imóveis e veículos de Bens, pelo custo de aquisição (financiado, pelo que já foi pago até 31/12).
        Fica de fora: conta corrente, poupança, renda fixa fora da B3, exterior, cripto e previdência; para esses, use o informe de cada instituição. Localização {LOCALIZACAO}.
      </TooltipContent>
    </Tooltip></TooltipProvider>
  )
  const cadButton = <Button size="sm" variant="outline" onClick={() => setCadOpen(true)}>Cadastro de CNPJs{pendCount > 0 && <Badge className="ml-1 h-4 min-w-4 rounded-full bg-s-duvida px-1 text-2xs text-background">{pendCount}</Badge>}</Button>

  return (
    <div className="flex flex-col gap-4">
      {embedded
        ? <div className="flex flex-wrap items-center justify-between gap-3">{yearNav}{cadButton}</div>
        : <PageHeader title="Declaração de IR" subtitle={yearNav} actions={cadButton} className="mb-0" />}
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {pendCount > 0 && <PendenciaCnpj pend={pend} onCompletar={() => setCadOpen(true)} />}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1 truncate text-sm font-semibold text-foreground">Sua declaração de {year + 1} está {pct}% pronta{info}</span>
            <span className="truncate text-xs text-muted-foreground">{pronto} de {totalItens} itens montados com o que o yield já sabe · bens {formatBRL(total)} em 31/12 (era {formatBRL(totalPrev)}) · DARF pago {formatBRL(darf)}</span>
          </div>
        </CardContent>
        <FichasProntas fichas={d.fichas} />
      </Card>

      <CopiarPrograma key={year} passos={d.passos()} />

      <Sheet open={cadOpen} onOpenChange={setCadOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader><SheetTitle>Cadastro de CNPJs</SheetTitle><SheetDescription>empresas, fundos e corretoras que vão na discriminação</SheetDescription></SheetHeader>
          <div className="px-4 pb-4">
            <CadastroDaDeclaracao d={d} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
