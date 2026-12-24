import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { notaDe, respostasDoTicker, type Modelo } from '../../domain/diagrama'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'
import { aplicarRespostas } from '../aportar/build'

export function Questionario({ ticker, modelo, open, onOpenChange }: { ticker: string; modelo: Modelo; open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <Corpo ticker={ticker} modelo={modelo} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

/** Monta junto com o conteúdo do diálogo: o rascunho recomeça das respostas gravadas a cada abertura. */
function Corpo({ ticker, modelo, onClose }: { ticker: string; modelo: Modelo; onClose(): void }) {
  const { data, api, reload } = useData()
  const [resp, setResp] = useState(() => respostasDoTicker(ticker, data.respostas, data.events))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const perguntas = data.perguntas[modelo]
  const { nota, respondidas, total } = notaDe(resp, perguntas)

  const responder = (id: string, v: string) => setResp(atual => {
    const { [id]: _, ...resto } = atual
    return v === 'sim' || v === 'nao' ? { ...resto, [id]: v === 'sim' } : resto
  })
  const salvar = async () => {
    setSaving(true)
    try {
      await api.repo.saveRespostas(aplicarRespostas(data.respostas, ticker, resp, data.events))
      await reload()
      onClose()
    } catch (e) {
      setError(`Não foi possível salvar: ${errText(e)}`)
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Nota de {ticker}</DialogTitle>
        <DialogDescription>Cada “sim” soma 1 e cada “não” tira 1. “Pular” não conta.</DialogDescription>
      </DialogHeader>
      {/* altura fixa: a área de rolagem do Radix não rola só com max-height */}
      <ScrollArea className="h-96 max-h-[50vh]">
        <div className="flex flex-col gap-4 pr-3">
          {perguntas.map(q => (
            <div key={q.id} className="flex flex-col gap-1.5 text-sm">
              <p><strong>{q.criterio}</strong></p>
              <p className="text-muted-foreground">{q.texto}</p>
              <ToggleGroup type="single" variant="outline" size="sm" aria-label={q.criterio}
                value={resp[q.id] === undefined ? 'pular' : resp[q.id] ? 'sim' : 'nao'} onValueChange={v => responder(q.id, v)}>
                <ToggleGroupItem value="sim">Sim</ToggleGroupItem>
                <ToggleGroupItem value="nao">Não</ToggleGroupItem>
                <ToggleGroupItem value="pular">Pular</ToggleGroupItem>
              </ToggleGroup>
            </div>
          ))}
        </div>
      </ScrollArea>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="items-center">
        <span className="mr-auto text-sm tabular-nums" aria-live="polite">{nota === null ? 'sem nota' : `Nota ${nota} · ${respondidas}/${total}`}</span>
        <Button disabled={saving} onClick={() => void salvar()}>Salvar</Button>
      </DialogFooter>
    </>
  )
}
