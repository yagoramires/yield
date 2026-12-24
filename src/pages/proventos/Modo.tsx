import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { saveProventosMode, type ProventosMode } from '../../db/repo'
import { useData } from '../../state/DataProvider'
import { errText } from '../../domain/text'
import { Card } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

/** O que a pessoa faz com os proventos: decide se eles pagam as próximas compras (não saem do bolso) no Resumo de investimentos. */
export function ProventosModo() {
  const { db, data, reload } = useData()
  const [error, setError] = useState<string | null>(null)
  const pick = async (mode: ProventosMode) => {
    try { await saveProventosMode(db, mode); await reload(); setError(null) } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }
  return (
    <Card className="gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground" aria-hidden><Wallet size={16} /></span>
        <div className="min-w-48 flex-1">
          <h2 className="text-sm font-medium text-foreground">{data.proventos === 'reinvisto' ? 'Os proventos pagam as próximas compras' : 'Os proventos ficam na corretora'}</h2>
          <p className="text-xs text-muted-foreground">
            {data.proventos === 'reinvisto'
              ? 'Cada provento entra numa caixinha e as próximas compras usam primeiro o que tem nela: só o resto conta como dinheiro do seu bolso.'
              : 'Os proventos não pagam compras: tudo que você comprou conta como dinheiro do seu bolso.'} Em qualquer caso, o resultado soma os proventos recebidos.
          </p>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" aria-label="O que você faz com os proventos" className="max-sm:ml-11" value={data.proventos} onValueChange={v => { if (v) void pick(v as ProventosMode) }}>
          {([['reinvisto', 'Reinvisto'], ['saco', 'Saco da corretora']] as const).map(([m, l]) => (
            <ToggleGroupItem key={m} value={m} className="px-3 text-xs">{l}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
    </Card>
  )
}
