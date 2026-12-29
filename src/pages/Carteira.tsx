import { Plus, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { HeroCard, HeroLinhas } from '@/components/HeroCard'
import { Money } from '@/components/Money'
import { StackedBar } from '@/components/StackedBar'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { monthOf } from '../domain/money'
import { rfJurosByMonth } from '../domain/rendaFixa'
import { todayISO, useData } from '../state/DataProvider'
import { useHideValues } from '../ui/HideValues'
import { AtivoDialog, emptyForm, formOf, type AtivoForm } from './carteira/AtivoDialog'
import { carteiraClasses, carteiraItems, classVar, composicao, comPrevidencia, duplicates, NO_SEGMENT, pickClass, rfGroup, type Item } from './carteira/build'
import { yahooSymbol } from '../domain/ledger'
import { pct, sign, when } from './carteira/fmt'
import { Lista } from './carteira/Lista'
import { ClassPanel, ItemPanel } from './carteira/Painel'
import { SegmentOptions } from './carteira/Segmentos'
import { investidoEResultado } from './resumoInvestimentos/build'
import type { SectionId } from './configuracoes/secoes'


export function Carteira({ onOpenSettings, initialClass = null, initialItem = null }: { onOpenSettings(at?: SectionId): void; initialClass?: string | null; initialItem?: string | null }) {
  const { data, derived, refreshing, refreshQuotesNow, binance } = useData()
  const { portfolio: p } = derived
  const { brl } = useHideValues()
  const isMobile = useIsMobile()
  const [sel, setSel] = useState<string | null>(null)
  const [sheet, setSheet] = useState(!!(initialClass || initialItem))
  const [form, setForm] = useState<AtivoForm | null>(null)

  const classes = comPrevidencia(carteiraClasses(p))
  const items = carteiraItems(p, [...data.manualAssets, ...derived.bank])
  // subgrupo de cada ativo na lista: renda fixa pelo tipo (ETF, Tesouro, CDB…); bolsa e exterior pelo segmento
  const segOf = (symbol: string | null) => (symbol && data.segments.find(x => x.symbol === symbol)?.segment) || NO_SEGMENT
  const groupOf = (i: Item): string | null =>
    i.cls === 'renda_fixa' ? (i.kind === 'bolsa' ? 'ETF' : rfGroup(i.name))
      : i.kind === 'bolsa' ? segOf(yahooSymbol(i.row.ticker))
        : i.kind === 'manual' && i.cls === 'exterior' ? segOf(i.a.quoteSymbol) : null
  const groups = classes.map(c => ({ c, items: items.filter(i => i.cls === c.key).sort((a, b) => Number(a.closed) - Number(b.closed) || (b.valueCents ?? -1) - (a.valueCents ?? -1)) }))
  const dup = duplicates(p, data.manualAssets, derived.bank)
  const dupIds = new Set([...dup.keys()].map(id => `m:${id}`))
  const valid = (s: string | null) => s !== null && (s.startsWith('cls:') ? classes.some(c => `cls:${c.key}` === s) : items.some(i => i.id === s))
  // escolha: a clicada; senão o ativo pedido pelo Aportar ou a classe pedida pelo Resumo; senão o primeiro ativo da maior classe
  const fallback = valid(initialItem) ? initialItem : initialClass ? `cls:${pickClass(classes, initialClass)}` : groups[0]?.items[0] ? groups[0].items[0].id : classes[0] ? `cls:${classes[0].key}` : null
  const current = valid(sel) ? sel : fallback
  const item = items.find(i => i.id === current)
  const cls = classes.find(c => (item ? c.key === item.cls : `cls:${c.key}` === current))
  const pick = (s: string) => { setSel(s); setSheet(true) }

  const { investidoCents, resultadoCents } = investidoEResultado(p, data, monthOf(todayISO()))
  // mesma janela da renda passiva: 12 meses de calendário até o atual
  const income12 = p.dividends12mCents + rfJurosByMonth(data.rfMoves, monthOf(todayISO()), 12).reduce((s, m) => s + m.cents, 0)
  const lastQuote = data.quotes.filter(q => q.source === 'yahoo').map(q => q.fetchedAt).sort().at(-1)
  const count = items.filter(i => !i.closed).length

  const panel = item && cls
    ? <ItemPanel key={item.id} item={item} classValueCents={cls.valueCents} dupFrom={item.kind === 'manual' ? dup.get(item.a.id) ?? null : null}
        onEdit={() => item.kind === 'manual' && setForm(formOf(item.a))} onOpenSettings={onOpenSettings} onGone={() => { setSel(null); setSheet(false) }} />
    : cls ? <ClassPanel key={cls.key} c={cls} onOpenSettings={onOpenSettings} onAdd={() => setForm(emptyForm(cls.key))}
        secoes={composicao(cls.key, groups.find(g => g.c.key === cls.key)!.items, groupOf, todayISO())}
        dupCount={groups.find(g => g.c.key === cls.key)!.items.filter(i => dupIds.has(i.id)).length}
        dupFrom={groups.find(g => g.c.key === cls.key)!.items.map(i => (i.kind === 'manual' ? dup.get(i.a.id) : undefined)).find(Boolean) ?? null} />
    : null

  return (
    <>
      <SegmentOptions id="seg-opcoes" segments={data.segments} />
      <PageHeader title="Carteira"
        subtitle={<span title="Cotações do Yahoo, com atraso de uns 15 minutos">{count} {count === 1 ? 'ativo' : 'ativos'}. {lastQuote ? `Cotações de ${when(lastQuote)}.` : 'Sem cotações do Yahoo ainda.'}</span>}
        actions={<>
          <Button variant="outline" disabled={refreshing} onClick={() => void refreshQuotesNow()} aria-label="Atualizar cotações" title="Atualizar cotações">
            <RefreshCw className={cn(refreshing && 'animate-spin')} /><span className="hidden sm:inline">{refreshing ? 'Atualizando…' : 'Atualizar cotações'}</span>
          </Button>
          <Button onClick={() => setForm(emptyForm(cls?.key ?? null))}><Plus />Ativo</Button>
        </>} />
      {binance.error && !classes.some(c => c.key === 'cripto') && (
        <p className="text-sm text-muted-foreground"><span className="text-destructive">Binance:</span> {binance.error} <Button variant="link" size="xs" className="h-auto p-0" onClick={() => onOpenSettings('contas')}>Configurações</Button></p>
      )}

      <HeroCard label="Hoje sua carteira vale" value={<Money cents={p.totalValueCents} />} side={<HeroLinhas items={[
        { label: 'Resultado', value: sign(resultadoCents, brl(resultadoCents)), detail: `${investidoCents > 0 ? `${pct(resultadoCents / investidoCents)}, ` : ''}sem os proventos${p.noCostCount ? `, ${p.noCostCount} ${p.noCostCount === 1 ? 'item' : 'itens'} fora` : ''}` },
        { label: 'Proventos em 12 meses', value: brl(income12), detail: `com juros, média de ${brl(Math.round(income12 / 12))} por mês` },
      ]} />}>
        Você investiu {brl(investidoCents)}.{p.missingQuotes.length > 0 && <span className="font-semibold text-s-duvida"> {p.missingQuotes.length} sem cotação.</span>}
      </HeroCard>

      {classes.some(c => c.valueCents > 0) && <Card><StackedBar format={c => <Money cents={c} plain />} segments={classes.map(c => ({ label: c.label, value: c.valueCents, color: classVar(c.key), onClick: () => pick(`cls:${c.key}`) }))} /></Card>}

      {classes.length === 0 ? (
        <Card className="gap-2">
          <b className="text-foreground">{data.notes.length ? 'Nenhuma posição agora' : 'Comece importando da B3'}</b>
          <p className="text-sm text-muted-foreground">{data.notes.length ? 'Tudo o que você tinha foi vendido. Lance compras em Notas, importe da B3 ou adicione um ativo no botão Ativo. ' : ''}Baixe os relatórios de Negociação, Proventos Recebidos, Movimentação e Posição na Área do Investidor e importe em Configurações. Ações do exterior, dólar e cripto entram no botão Ativo; cripto também pela Binance em Configurações.</p>
          <div className="mt-2"><Button onClick={() => onOpenSettings('importar')}>Ir para Configurações</Button></div>
        </Card>
      ) : (
        <div className="grid items-start gap-4.5 md:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)] md:gap-6">
          <Card className="min-w-0"><Lista groups={groups} groupOf={groupOf} selected={current} dupIds={dupIds} onItem={pick} onClass={k => pick(`cls:${k}`)} /></Card>
          {!isMobile && panel && <Card className="min-w-0 md:sticky md:top-6 md:max-h-[calc(100svh-3rem)] md:overflow-y-auto">{panel}</Card>}
        </div>
      )}

      {isMobile && (
        <Sheet open={sheet && !!panel} onOpenChange={setSheet}>
          <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-3xl p-5 pt-12">
            <SheetHeader className="sr-only"><SheetTitle>{item?.name ?? cls?.label}</SheetTitle><SheetDescription>Detalhes</SheetDescription></SheetHeader>
            {panel}
          </SheetContent>
        </Sheet>
      )}

      <AtivoDialog initial={form} onClose={() => setForm(null)} onSaved={k => { setForm(null); setSel(`cls:${k}`) }} />
    </>
  )
}
