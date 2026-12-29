import { Info } from 'lucide-react'
import { useState } from 'react'
import { LOCALIZACAO } from '../../domain/declaracao'
import { formatBRL } from '../../domain/money'
import { CopiarPrograma } from './Copy'
import { BlocoDaDeclaracao, BotaoCadastro, PendenciaCnpj, TopoDaDeclaracao, useDeclaracao } from './useDeclaracao'
import { CarregandoLinhas } from '@/components/Carregando'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/** Pré-declaração do modo simples: o passo a passo na ordem das fichas do programa; o cadastro de CNPJs abre ao lado. */
export function DeclaracaoSimples({ topo }: { topo: HTMLElement | null }) {
  const d = useDeclaracao()
  const { year, error, pend, pendCount, darf } = d
  const [cadOpen, setCadOpen] = useState(false)
  // o passo a passo não tem estas duas fichas: sem o aviso, a pessoa entregaria sem elas
  const fora = d.carregando ? [] : [d.mesesRvFora > 0 && 'Renda variável (vendas na bolsa)', d.exterior().length > 0 && 'Rendimentos do exterior (dividendos de BDR)'].filter(Boolean)

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <TopoDaDeclaracao d={d} topo={topo} aberto={cadOpen} onAberto={setCadOpen} />
      {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
      <BlocoDaDeclaracao d={d} />
      {pendCount > 0 && <PendenciaCnpj pend={pend} onCompletar={() => setCadOpen(true)} />}
      {d.carregando ? <Card><CarregandoLinhas label="Montando o passo a passo…" n={5} /></Card> : <CopiarPrograma key={year} passos={d.passos()} />}
      {fora.length > 0 && <p className="rounded-2xl bg-aviso px-4 py-3 text-sm text-s-duvida">Nesta declaração você também precisa preencher {fora.join(' e ')}. O passo a passo não inclui: veja os valores no modo avançado.</p>}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs text-muted-foreground">
        <span>DARF pago no ano: {formatBRL(darf)}</span>
        <TooltipProvider><Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="O que entra na pré-declaração"><Info aria-hidden /></Button></TooltipTrigger>
          <TooltipContent className="max-w-80 text-xs">
            Entra: ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 e os imóveis e veículos de Bens, pelo custo de aquisição (financiado, pelo que já foi pago até 31/12).
            Fica de fora: conta corrente, poupança, renda fixa fora da B3, exterior, cripto e previdência; para esses, use o informe de cada instituição. Localização {LOCALIZACAO}.
          </TooltipContent>
        </Tooltip></TooltipProvider>
        <BotaoCadastro d={d} onClick={() => setCadOpen(true)} className="ml-auto sm:hidden" />
      </div>
    </div>
  )
}
