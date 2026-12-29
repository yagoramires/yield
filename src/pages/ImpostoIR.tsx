import { useState } from 'react'
import { Imposto } from './Imposto'
import { Declaracao } from './Declaracao'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/PageHeader'

/** "Imposto de Renda": o imposto das vendas mês a mês e a pré-declaração anual, com abas. O ano e os botões de cada aba vão para o cabeçalho. */
export function ImpostoIR() {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [aba, setAba] = useState('mes')
  return (
    <>
      <PageHeader title="Imposto de Renda" actions={<div ref={setSlot} className="flex flex-wrap items-center gap-2" />} />
      <Tabs value={aba} onValueChange={setAba} className="gap-4.5 md:gap-6">
        <TabsList>
          <TabsTrigger value="mes" className="px-3">Mês a mês</TabsTrigger>
          <TabsTrigger value="pre" className="px-3">Pré-declaração</TabsTrigger>
        </TabsList>
        <TabsContent value="mes"><Imposto topo={slot} /></TabsContent>
        {/* sempre montada: trocar de aba não pode apagar o que já foi copiado */}
        <TabsContent value="pre" forceMount className="data-[state=inactive]:hidden"><Declaracao topo={aba === 'pre' ? slot : null} /></TabsContent>
      </Tabs>
    </>
  )
}
