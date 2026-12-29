import { MoreHorizontal, Plus, RefreshCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Money } from '@/components/Money'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { modeloDe, notaDe, respostasDoTicker } from '../../domain/diagrama'
import { yahooSymbol } from '../../domain/ledger'
import { editCents, formatCents } from '../../domain/money'
import type { Cents } from '../../domain/types'
import { brDate, errText, monthName } from '../../domain/text'
import { todayISO, useData } from '../../state/DataProvider'
import { useHideValues } from '../../ui/HideValues'
import { useViewMode } from '../../ui/mode'
import { parseMoney } from '../notas/build'
import type { SectionId } from '../configuracoes/secoes'
import { Linhas } from '../resumoInvestimentos/Linhas'
import { BOLSA, classTitle, type ClassKey, type ClassSummary, type Item, type Secao } from './build'
import { Composicao } from './Composicao'
import { pct, qtyText, sign, when } from './fmt'
import { Questionario } from './Questionario'
import { Segmentos } from './Segmentos'
import { useCloses } from './useCloses'

const PARTIAL = 'Parte do histórico não tem custo em real conhecido (paga com outra cripto ou moeda, ou uma fonte não foi lida). Informe à mão se souber.'
// provento por cota tem frações de centavo (FII paga R$ 0,085); não é dinheiro da pessoa, então fica fora da máscara
const perShare = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 })
const tone = (v: number | null) => (v === null || v === 0 ? '' : v > 0 ? 'text-pos' : 'text-destructive')
const ASSET_LABEL: Record<string, string> = { Ação: 'Ação', FII: 'FII', ETF: 'ETF', BDR: 'BDR', 'ETF RF': 'ETF de renda fixa' }

/** Linha "rótulo … valor" do painel. */
function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b py-2.5 text-sm last:border-0">
      <span className="min-w-0 text-muted-foreground">{label}{hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}</span>
      <span className="shrink-0 text-right tabular-nums">{children}</span>
    </div>
  )
}

/** Diálogo curto com um campo de valor (preço à mão, aportado); `initial` null = fechado. */
function ValueDialog({ initial, ...rest }: { title: string; description: string; label: string; initial: string | null; onSave(text: string): Promise<void>; onClose(): void }) {
  return <Dialog open={initial !== null} onOpenChange={o => !o && rest.onClose()}>{initial !== null && <ValueBody initial={initial} {...rest} />}</Dialog>
}

function ValueBody({ title, description, label, initial, onSave, onClose }: { title: string; description: string; label: string; initial: string; onSave(text: string): Promise<void>; onClose(): void }) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  return (
    <DialogContent className="sm:max-w-sm">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); onSave(text).catch(err => setError(errText(err))) }}>
        <Input autoFocus inputMode="decimal" placeholder="0,00" aria-label={label} value={text} onChange={e => setText(e.target.value)} />
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Salvar</Button></DialogFooter>
      </form>
    </DialogContent>
  )
}

/** Saldo da Binance: quando foi lido, atualizar, buscar o aportado no histórico e os avisos (Earn, erro). */
export function BinanceInfo({ onOpenSettings }: { onOpenSettings(at?: SectionId): void }) {
  const { data, binance, refreshQuotesNow } = useData()
  const fetchedAt = data.cryptoBalances[0]?.fetchedAt
  const computed = data.cryptoBalances.some(c => c.costCents !== null && !c.costManual)
  if (!data.cryptoBalances.some(c => c.qty > 0) && !binance.error) return null
  return (
    <section className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">Binance{fetchedAt && ` · saldo de ${when(fetchedAt)}`}</span>
        {binance.earnSkipped && <Badge variant="outline" title="A chave não tem acesso aos saldos do Earn">Earn não lido</Badge>}
        {binance.error && <Badge variant="outline" className="border-destructive/40 text-destructive" title={binance.error}>erro na Binance</Badge>}
      </div>
      {binance.error && <p className="text-xs text-muted-foreground">{binance.error} <Button variant="link" size="xs" className="h-auto p-0" onClick={() => onOpenSettings('contas')}>Configurações</Button></p>}
      {binance.noKey ? <p className="text-xs text-muted-foreground">Não conectada: este é o último saldo lido. <Button variant="link" size="xs" className="h-auto p-0" onClick={() => onOpenSettings('contas')}>Conectar ou remover</Button></p> : (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={binance.syncing} onClick={() => void binance.syncNow().then(refreshQuotesNow)}><RefreshCw className={cn(binance.syncing && 'animate-spin')} />{binance.syncing ? 'Lendo…' : 'Atualizar saldo'}</Button>
        <Button variant="outline" size="sm" disabled={binance.cost.loading} onClick={() => void binance.fetchCost()}>{binance.cost.loading ? 'Lendo histórico…' : 'Buscar aportado na Binance'}</Button>
      </div>
      )}
      {binance.cost.loading && <p className="text-xs text-muted-foreground" role="status">Lendo o histórico da Binance (leva alguns minutos): {binance.cost.progress ?? 'começando…'}</p>}
      {binance.cost.note && <p className="text-xs text-muted-foreground">{binance.cost.note}</p>}
      {computed && <p className="text-xs text-muted-foreground">Aportado (Binance): custo médio do histórico; o pago em dólar digital (USDT e afins) usa o dólar do fechamento do mês.</p>}
    </section>
  )
}

/** Painel de uma classe (ao clicar no título do grupo): total, resultado, avisos da classe e do que ela é feita (na bolsa, os segmentos com meta). */
export function ClassPanel({ c, secoes, dupCount, dupFrom, onOpenSettings, onAdd }: { c: ClassSummary; secoes: Secao[]; dupCount: number; dupFrom: string | null; onOpenSettings(at?: SectionId): void; onAdd(): void }) {
  const { data, derived } = useData()
  // só a previdência aparece sem nada dentro (comPrevidencia)
  if (!c.count) return (
    <div className="flex flex-col items-start gap-3">
      <h2 className="text-xl font-semibold">{c.label}</h2>
      <p className="text-sm text-muted-foreground">Nenhuma previdência ainda. Cadastre o seu PGBL ou VGBL com o valor de hoje e quanto você já aportou: ele entra no patrimônio e o app mostra quanto rendeu.</p>
      <p className="text-sm text-muted-foreground">Se o banco conectado informar a previdência, ela aparece aqui sozinha.</p>
      <Button size="sm" onClick={onAdd}><Plus />Cadastrar previdência</Button>
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-xs text-muted-foreground">{c.count} {c.count === 1 ? 'item' : 'itens'} · {Math.round(c.pct * 100)}% do patrimônio</p>
        <h2 className="text-xl font-semibold">{c.label}</h2>
        <Money cents={c.valueCents} className="cifra-m mt-1 block text-3xl leading-tight font-semibold tracking-tight" />
        <p className="mt-1 text-xs text-muted-foreground">
          {c.gainPct === null ? 'sem custo informado' : c.usdGain ? <span className={tone(c.gainPct)}>US$ {pct(c.gainPct)}</span> : <><span className={tone(c.gainCents)}>{sign(c.gainCents!, formatCents(c.gainCents!))} ({pct(c.gainPct)})</span> sobre o custo</>}
        </p>
        {c.missingQuotes > 0 && <Badge variant="outline" className="mt-2 border-s-duvida/40 text-s-duvida">{c.missingQuotes} sem cotação</Badge>}
      </div>
      {dupCount > 0 && <p className="rounded-md border border-s-duvida/40 p-3 text-xs text-muted-foreground"><b className="text-s-duvida">Pode estar contado duas vezes.</b> {dupCount === 1 ? 'Um ativo manual' : `${dupCount} ativos manuais`} desta classe {dupCount === 1 ? 'pode já vir' : 'podem já vir'} {dupFrom}; se for o caso, exclua no menu ⋯ do ativo.</p>}
      {c.key === 'exterior' && data.manualAssets.some(a => a.currency === 'USD' && a.costCents !== null) && <p className="text-xs text-muted-foreground">O rendimento do exterior é em dólar; no patrimônio e no resultado em reais, o aportado em US$ é convertido pelo dólar de hoje (sem a variação do câmbio).</p>}
      {c.key === 'renda_fixa' && !derived.portfolio.rf.length && <p className="text-xs text-muted-foreground">Nenhum título da B3 ainda. Importe a Posição e a Movimentação da Área do Investidor em <Button variant="link" size="xs" className="h-auto p-0" onClick={() => onOpenSettings('importar')}>Configurações › Importar arquivos</Button>.</p>}
      {c.key === 'cripto' && <BinanceInfo onOpenSettings={onOpenSettings} />}
      {BOLSA.includes(c.key) ? <Segmentos cls={c.key} /> : <Composicao secoes={secoes} />}
    </div>
  )
}

/** Painel do ativo escolhido: dados, resultado, mini gráfico, detalhes e as ações no menu ⋯. */
export function ItemPanel({ item, classValueCents, dupFrom, onEdit, onOpenSettings, onGone }: {
  item: Item; classValueCents: Cents; dupFrom: string | null; onEdit(): void; onOpenSettings(at?: SectionId): void; onGone(): void
}) {
  const { data, api, reload } = useData()
  const { brl } = useHideValues()
  const simples = useViewMode() === 'simples'
  const [dialog, setDialog] = useState<'price' | 'cost' | null>(null)
  const [confirm, setConfirm] = useState<'asset' | 'price' | null>(null)
  const [seg, setSeg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [perguntando, setPerguntando] = useState(false)
  const run = async (fn: () => Promise<void>) => { try { await fn(); setError(null); await reload() } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) } }

  const symbol = item.kind === 'bolsa' ? yahooSymbol(item.row.ticker) : item.kind === 'manual' ? item.a.quoteSymbol : null
  const quote = symbol ? data.quotes.find(q => q.symbol === symbol) : undefined
  const usd = item.kind === 'manual' && item.a.currency === 'USD'
  const money = (c: number) => (usd ? `US$ ${formatCents(c)}` : brl(c))
  const closes = useCloses(item.kind === 'bolsa' || (item.kind === 'manual' && item.a.quoteSymbol && item.a.assetClass !== 'dolar') ? symbol : null)
  const months = closes ? [...closes.keys()].sort().slice(-13) : []

  const fromPluggy = item.kind === 'manual' && !!item.a.sourceKey?.startsWith('pluggy:')
  const base = item.kind === 'bolsa' ? item.row.costCents : item.kind === 'rf' ? item.h.appliedCents ?? item.h.investedCents : item.kind === 'cripto' ? item.c.costCents : item.m?.usdCostCents && item.usd ? item.m.usdCostCents : item.m?.costCents ?? null
  const bal = item.kind === 'cripto' ? data.cryptoBalances.find(b => b.asset === item.c.asset) : undefined

  // linha de cima: classe · segmento · corretora (ou emissor)
  const segment = item.kind === 'bolsa' ? data.segments.find(s => s.symbol === symbol) : undefined
  const brokers = item.kind === 'bolsa' ? [...new Set(data.trades.filter(t => t.ticker === item.row.ticker).map(t => t.broker).filter(Boolean))] : []
  const top = [
    item.kind === 'bolsa' ? ASSET_LABEL[item.row.assetType] ?? classTitle(item.cls) : classTitle(item.cls),
    segment?.segment, brokers.join(', ') || null,
    item.kind === 'rf' ? item.h.issuer ?? (/^tesouro/i.test(item.h.name) ? 'Tesouro Nacional' : null) : null,
  ].filter(Boolean).join(' · ')

  const modelo = item.kind === 'bolsa' ? modeloDe(item.row.assetType) : null
  const nota = modelo && item.kind === 'bolsa' ? notaDe(respostasDoTicker(item.row.ticker, data.respostas, data.events), data.perguntas[modelo]) : null

  const menu: ReactNode[] = []
  if (item.kind === 'bolsa') {
    menu.push(<DropdownMenuItem key="p" onSelect={() => setDialog('price')}>Preço à mão…</DropdownMenuItem>)
    if (quote?.source === 'manual') menu.push(<DropdownMenuItem key="rp" onSelect={() => setConfirm('price')}>Voltar ao preço do Yahoo</DropdownMenuItem>)
    if (BOLSA.includes(item.row.assetType as ClassKey)) menu.push(<DropdownMenuItem key="s" onSelect={() => setSeg(segment?.segment ?? '')}>Editar segmento</DropdownMenuItem>)
  }
  if (item.kind === 'cripto') menu.push(<DropdownMenuItem key="c" onSelect={() => setDialog('cost')}>Informar aportado…</DropdownMenuItem>)
  if (item.kind === 'manual' && !fromPluggy) {
    menu.push(<DropdownMenuItem key="e" onSelect={onEdit}>Editar</DropdownMenuItem>, <DropdownMenuSeparator key="sep" />,
      <DropdownMenuItem key="x" variant="destructive" onSelect={() => setConfirm('asset')}>Excluir</DropdownMenuItem>)
  }

  const saveSeg = () => {
    const text = seg ?? ''
    setSeg(null)
    // vazio volta ao do Yahoo (apaga; a próxima atualização busca de novo)
    return run(() => (text.trim() ? api.repo.saveSegment({ symbol: symbol!, segment: text.trim(), source: 'manual' }) : api.repo.deleteSegment(symbol!)))
  }

  const div = item.kind === 'bolsa' ? data.quoteDividends.find(d => d.symbol === symbol) : undefined
  const yearAgo = `${Number(todayISO().slice(0, 4)) - 1}${todayISO().slice(4)}`
  const prov12 = item.kind === 'bolsa' ? data.dividends.filter(d => d.ticker === item.row.ticker && d.payDate > yearAgo).reduce((s, d) => s + d.amountCents, 0) : 0
  const provTotal = item.kind === 'bolsa' ? data.dividends.filter(d => d.ticker === item.row.ticker).reduce((s, d) => s + d.amountCents, 0) : 0

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{top}</p>
          <h2 className="truncate text-xl font-semibold">{item.name}</h2>
        </div>
        {menu.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Ações de ${item.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{menu}</DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div>
        {item.kind === 'rf' && item.h.closed
          ? <p className="text-3xl leading-tight font-semibold tracking-tight">{item.h.gainCents === null ? '—' : <>recebido <Money cents={item.h.receivedCents} /></>}</p>
          : item.valueCents === null ? <p className="text-3xl leading-tight font-semibold tracking-tight text-muted-foreground">sem cotação</p>
          : <Money cents={item.valueCents} className="cifra-m block text-3xl leading-tight font-semibold tracking-tight" />}
        <p className="mt-1 text-sm text-muted-foreground">
          {item.gainCents === null ? (base === null ? 'sem custo informado: fica fora do resultado' : '—')
            : <><span className={cn('font-semibold', tone(item.gainCents))}>{sign(item.gainCents, money(Math.abs(item.gainCents)))}{item.gainPct !== null && ` (${pct(item.gainPct)})`}</span>{base !== null && <> sobre os {money(base)} que você pagou</>}</>}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {item.valueCents === null && !item.closed && <Badge variant="outline" className="border-s-duvida/40 text-s-duvida">sem cotação</Badge>}
        {quote?.source === 'manual' && <Badge variant="outline">preço à mão</Badge>}
        {dupFrom && <Badge variant="outline" className="border-s-duvida/40 text-s-duvida" title={`Se este dinheiro já vem ${dupFrom}, exclua para não contar duas vezes.`}>pode estar duplicado</Badge>}
        {fromPluggy && <Badge variant="secondary">do banco, pela Pluggy</Badge>}
        {item.closed && <Badge variant="secondary">encerrado</Badge>}
        {item.kind === 'rf' && item.h.needsNewerPosicao && <Badge variant="outline" className="border-s-duvida/40 text-s-duvida">importe uma Posição mais recente</Badge>}
        {!!bal?.costPartial && item.kind === 'cripto' && item.c.costCents !== null && <Badge variant="outline" title={PARTIAL}>aportado parcial</Badge>}
      </div>
      {dupFrom && <p className="text-xs text-muted-foreground">Se este dinheiro já vem {dupFrom}, exclua o ativo manual (menu ⋯) para não contar duas vezes.</p>}

      {months.length > 1 && (
        <Linhas className="h-32" series={[{ label: 'fechamento', values: months.map(m => closes!.get(m)!), color: 'var(--primary)', area: true }]}
          labels={months.map(m => `${monthName(m).slice(0, 3).toLowerCase()}/${m.slice(2, 4)}`)} ticks={[0, Math.floor((months.length - 1) / 2), months.length - 1]}
          format={c => (usd ? `US$ ${formatCents(c)}` : perShare(c / 100))} tickFormat={() => ''} ariaLabel={`Fechamentos mensais de ${item.name}`} />
      )}

      <div className="flex flex-col">
        {item.kind === 'bolsa' && <>
          <Row label="Quantidade">{qtyText(item.row.qty)} {item.row.qty === 1 ? 'cota' : 'cotas'}</Row>
          <Row label="Preço médio" hint="o que você pagou por cota">{brl(item.row.avgPriceCents)}</Row>
          <Row label="Preço hoje" hint={quote ? (quote.source === 'manual' ? 'à mão' : `Yahoo, ${when(quote.fetchedAt)}`) : undefined}>{item.row.priceCents === null ? '—' : brl(item.row.priceCents)}</Row>
          <Row label="Proventos em 12 meses" hint={div ? `último ${perShare(div.lastAmount)} por cota · ${brDate(div.lastDate).slice(0, 5)}` : undefined}>
            {prov12 ? <Money cents={prov12} sign="+" tone="pos" /> : '—'}
          </Row>
          {provTotal > prov12 && <Row label="Proventos desde o início"><Money cents={provTotal} sign="+" tone="pos" /></Row>}
          {!simples && div && item.row.priceCents ? <Row label="Dividend yield 12m">{`${((div.sum12m * 100 / item.row.priceCents) * 100).toFixed(1).replace('.', ',')}%`}</Row> : null}
          {!simples && BOLSA.includes(item.row.assetType as ClassKey) && (
            <Row label="Segmento" hint={segment?.source === 'manual' ? 'digitado à mão' : undefined}>
              {seg !== null ? (
                <form className="flex items-center gap-1.5" onSubmit={e => { e.preventDefault(); void saveSeg() }}>
                  <Input autoFocus list="seg-opcoes" className="h-8 w-36" aria-label={`Segmento de ${item.name}`} placeholder="ex.: Logística" value={seg} onChange={e => setSeg(e.target.value)} onKeyDown={e => e.key === 'Escape' && setSeg(null)} />
                  <Button type="submit" size="sm">Salvar</Button>
                </form>
              ) : <Button variant="link" size="xs" className="h-auto p-0" onClick={() => setSeg(segment?.segment ?? '')}>{segment?.segment ?? 'definir'}</Button>}
            </Row>
          )}
          {!simples && <Row label="Custo">{brl(item.row.costCents)}</Row>}
          {modelo && nota && <>
            <Row label="Nota">
              <span className="mr-2">{nota.nota === null ? 'sem nota' : `${nota.nota} · ${nota.respondidas}/${nota.total}`}</span>
              <Button variant="link" size="xs" className="h-auto p-0" onClick={() => setPerguntando(true)}>{nota.respondidas ? 'Revisar' : 'Responder'}</Button>
            </Row>
            <Questionario ticker={item.row.ticker} modelo={modelo} open={perguntando} onOpenChange={setPerguntando} />
          </>}
        </>}
        {item.kind === 'rf' && <>
          {item.h.indexer && <Row label="Indexador">{item.h.indexer}</Row>}
          {item.h.maturity && <Row label="Vencimento">{brDate(item.h.maturity)}</Row>}
          <Row label="Aplicado">{item.h.appliedCents === null ? 'desconhecido' : brl(item.h.appliedCents)}</Row>
          {item.h.receivedCents > 0 && <Row label="Recebido" hint="juros e resgates">{brl(item.h.receivedCents)}</Row>}
          {item.h.asOf && <Row label="Valor de">{brDate(item.h.asOf)}</Row>}
          {item.h.closed && item.h.gainCents === null && <Row label="Resgate">sem valor de resgate na B3</Row>}
        </>}
        {item.kind === 'cripto' && <>
          <Row label="Quantidade">{qtyText(item.c.qty)} {item.c.asset}</Row>
          <Row label="Aportado" hint={item.c.costCents === null ? undefined : bal?.costManual ? 'à mão' : 'Binance'}>
            <Button variant="link" size="xs" className="h-auto p-0" onClick={() => setDialog('cost')}>{item.c.costCents === null ? 'informar' : brl(item.c.costCents)}</Button>
          </Row>
        </>}
        {item.kind === 'manual' && <>
          {item.a.quantity !== null && quote && <Row label="Quantidade × cotação" hint={quote.source === 'manual' ? 'à mão' : `Yahoo, ${when(quote.fetchedAt)}`}>{qtyText(item.a.quantity)} × {usd ? `US$ ${formatCents(quote.priceCents)}` : brl(quote.priceCents)}</Row>}
          {item.m?.usdCents != null && <Row label="Valor em dólar">US$ {formatCents(item.m.usdCents)}</Row>}
          {item.m?.valueCents == null && usd && item.m?.usdCents != null && <Row label="Em reais">sem dólar do dia</Row>}
          <Row label="Custo">{item.a.costCents === null ? 'não informado' : money(item.a.costCents)}</Row>
          <Row label={fromPluggy ? 'Saldo no banco em' : 'Valor informado em'}>{brDate(item.a.updatedAt)}</Row>
        </>}
        {!simples && item.valueCents !== null && classValueCents > 0 && <Row label="Parte da classe">{Math.round((item.valueCents / classValueCents) * 100)}%</Row>}
      </div>

      {item.kind === 'cripto' && <BinanceInfo onOpenSettings={onOpenSettings} />}
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

      {item.kind === 'bolsa' && (
        <ValueDialog title={`Preço à mão de ${item.name}`} description="Vale até você voltar ao preço do Yahoo; as atualizações automáticas não sobrescrevem." label={`Preço de ${item.name}`}
          initial={dialog === 'price' ? (quote?.source === 'manual' ? editCents(quote.priceCents) : '') : null} onClose={() => setDialog(null)}
          onSave={async text => {
            const cents = parseMoney(text, 'Preço')
            await api.repo.upsertQuote({ symbol: symbol!, priceCents: cents, fetchedAt: new Date().toISOString(), source: 'manual' })
            setDialog(null); await reload()
          }} />
      )}
      {item.kind === 'cripto' && (
        <ValueDialog title={`Aportado em ${item.c.asset}`} description="Quanto saiu do seu bolso, em reais. Deixe vazio para voltar ao calculado pela Binance." label={`Aportado em ${item.c.asset}`}
          initial={dialog === 'cost' ? (item.c.costCents === null ? '' : editCents(item.c.costCents)) : null} onClose={() => setDialog(null)}
          onSave={async text => {
            await api.rendaFixaRepo.setCryptoCost(item.c.asset, text.trim() ? parseMoney(text, 'Aportado', false) : null)
            setDialog(null); await reload()
          }} />
      )}
      <AlertDialog open={confirm !== null} onOpenChange={o => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'asset' ? `Excluir ${item.name}?` : 'Voltar ao preço do Yahoo?'}</AlertDialogTitle>
            <AlertDialogDescription>{confirm === 'asset' ? 'O ativo sai da carteira e do patrimônio.' : 'O preço à mão é apagado e a próxima atualização busca a cotação no Yahoo.'}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className={cn(confirm === 'asset' && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')} onClick={() => {
              const what = confirm
              setConfirm(null)
              if (what === 'asset' && item.kind === 'manual') void run(async () => { await api.repo.deleteManualAsset(item.a.id); onGone() })
              if (what === 'price') void run(() => api.repo.deleteQuote(symbol!))
            }}>{confirm === 'asset' ? 'Excluir' : 'Voltar ao Yahoo'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
