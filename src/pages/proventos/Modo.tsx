import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { type ProventosMode } from '../../db/repo'
import { useData } from '../../state/DataProvider'
import { errText } from '../../domain/text'
import { Card } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Saques } from './Saques'

/** O que a pessoa faz com os proventos: decide se eles pagam as próximas compras (não saem do bolso) no Resumo de investimentos. */
export function ProventosModo() {
  const { api, data, reload } = useData()
  const [error, setError] = useState<string | null>(null)
  const pick = async (mode: ProventosMode) => {
    try { await api.repo.saveProventosMode(mode); await reload(); setError(null) } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }
  return (
    <Card className="gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground" aria-hidden><Wallet size={16} /></span>
        <div className="min-w-48 flex-1">
          <h2 className="text-sm font-medium text-foreground">{data.proventos === 'reinvisto' ? 'Os proventos pagam as próximas compras' : 'Os proventos não pagam as compras'}</h2>
          <p className="text-xs text-muted-foreground">
            {data.proventos === 'reinvisto'
              ? 'Recebeu R$ 200 e comprou R$ 1.000 em ações? Só R$ 800 saíram do seu bolso. Se tirou uma parte para gastar, registre o saque.'
              : 'Recebeu R$ 200 e comprou R$ 1.000 em ações? Os R$ 1.000 saíram do seu bolso, porque os proventos foram para outra coisa.'} Muda só a conta do que saiu do bolso, no Resumo de investimentos.
          </p>
        </div>
        {data.proventos === 'reinvisto' && <Saques />}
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
