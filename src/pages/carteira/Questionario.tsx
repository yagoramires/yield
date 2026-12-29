import { useState } from 'react'
import { Barra } from '@/components/Barra'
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
      <DialogContent className="sm:max-w-160">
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
      <div className="flex items-end justify-between gap-4 pr-8">
        <DialogHeader className="gap-1 text-left">
          <DialogTitle className="text-xl">Nota de {ticker}</DialogTitle>
          <DialogDescription>{respondidas} de {total} respondidas. Cada “sim” soma 1 e cada “não” tira 1.</DialogDescription>
        </DialogHeader>
        <span className="shrink-0 text-heroi leading-none font-semibold tracking-tight tabular-nums" aria-live="polite"><span className="sr-only">Nota </span>{nota ?? '–'}</span>
      </div>
      <Barra real={respondidas} plan={total} label={`${respondidas} de ${total} respondidas`} />
      {/* altura fixa: a área de rolagem do Radix não rola só com max-height */}
      <ScrollArea className="h-160 max-h-[56dvh]">
        <div className="divide-y pr-3">
          {perguntas.map(q => (
            <div key={q.id} className="flex items-center justify-between gap-x-6 gap-y-2 py-3 text-sm max-sm:flex-col max-sm:items-start">
              <div className="min-w-0">
                <p className="font-semibold">{q.criterio}</p>
                <p className="text-xs text-muted-foreground">{q.texto}</p>
              </div>
              <ToggleGroup type="single" variant="outline" aria-label={q.criterio} className="shrink-0"
                value={resp[q.id] === undefined ? 'pular' : resp[q.id] ? 'sim' : 'nao'} onValueChange={v => responder(q.id, v)}>
                <ToggleGroupItem value="sim" className="h-7.5">Sim</ToggleGroupItem>
                <ToggleGroupItem value="nao" className="h-7.5">Não</ToggleGroupItem>
                <ToggleGroupItem value="pular" className="h-7.5">Pular</ToggleGroupItem>
              </ToggleGroup>
            </div>
          ))}
        </div>
      </ScrollArea>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button disabled={saving} onClick={() => void salvar()}>Salvar nota</Button>
      </DialogFooter>
    </>
  )
}
