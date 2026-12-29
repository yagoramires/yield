import { useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useData } from '../state/DataProvider'
import { AporteTab } from './aportar/AporteTab'
import { MetasTab } from './aportar/MetasTab'
import { PerguntasTab } from './aportar/PerguntasTab'
import { carteiraClasses } from './carteira/build'

export function Aportar({ onOpenCarteira }: { onOpenCarteira(ticker?: string): void }) {
  const { derived } = useData()
  const [tab, setTab] = useState('aporte')
  const header = <PageHeader title="Aportar" />

  if (!carteiraClasses(derived.portfolio).length) {
    return (
      <>
        {header}
        <Card className="gap-2">
          <b className="text-foreground">Ainda não há posições na carteira</b>
          <p className="text-sm text-muted-foreground">Adicione seus ativos na Carteira para planejar o aporte.</p>
          <div className="mt-2"><Button onClick={() => onOpenCarteira()}>Ir para a Carteira</Button></div>
        </Card>
      </>
    )
  }

  return (
    <>
      {header}
      <Tabs value={tab} onValueChange={setTab} className="gap-4.5 md:gap-6">
        <TabsList>
          <TabsTrigger value="aporte" className="px-3">Aporte</TabsTrigger>
          <TabsTrigger value="metas" className="px-3">Metas</TabsTrigger>
          <TabsTrigger value="perguntas" className="px-3">Perguntas</TabsTrigger>
        </TabsList>
        <TabsContent value="aporte"><AporteTab onOpenCarteira={onOpenCarteira} onOpenMetas={() => setTab('metas')} /></TabsContent>
        <TabsContent value="metas"><MetasTab /></TabsContent>
        <TabsContent value="perguntas"><PerguntasTab /></TabsContent>
      </Tabs>
    </>
  )
}
