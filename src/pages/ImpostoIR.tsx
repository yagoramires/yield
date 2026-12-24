import { useState } from 'react'
import { Imposto } from './Imposto'
import { Declaracao } from './Declaracao'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/PageHeader'

/** "Imposto de Renda": o imposto das vendas mês a mês e a pré-declaração anual, com abas. */
export function ImpostoIR() {
  const [pct, setPct] = useState<number | null>(null)
  return (
    <>
      <PageHeader title="Imposto de Renda" subtitle="O imposto das vendas mês a mês e o que vai na declaração anual." />
      <Tabs defaultValue="mes" className="gap-4">
        <TabsList>
          <TabsTrigger value="mes">Mês a mês</TabsTrigger>
          <TabsTrigger value="pre">Pré-declaração{pct !== null && <Badge className="font-mono tabular-nums">{pct}%</Badge>}</TabsTrigger>
        </TabsList>
        <TabsContent value="mes"><Imposto embedded /></TabsContent>
        {/* sempre montada: o % da aba sai dela mesmo com a aba fechada */}
        <TabsContent value="pre" forceMount className="data-[state=inactive]:hidden"><Declaracao embedded onProgresso={setPct} /></TabsContent>
      </Tabs>
    </>
  )
}
