import { Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { PossessionKind } from '../domain/records'
import { BEM_CODES, discriminacao, discriminacaoRf, LOCALIZACAO, RF_CODES, type Bem, type Rendimento, type StatusBem, type TipoRf } from '../domain/declaracao'
import { irDiscriminacao, KIND } from '../domain/bens'
import { editCents, formatBRL, formatCents } from '../domain/money'
import type { AssetType } from '../domain/types'
import { useViewMode } from '../ui/mode'
import { DeclaracaoSimples } from './declaracao/Simples'
import { CopiarPrograma, CopyButton } from './declaracao/Copy'
import { RendaVariavel, Rendimentos } from './declaracao/Rendimentos'
import { AnoNav, CadastroDaDeclaracao, FichasProntas, PendenciaCnpj, useDeclaracao } from './declaracao/useDeclaracao'
import { classColor } from './resumoInvestimentos/build'
import { ico } from '../ui/palette'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'

type Tab = 'bens' | 'rendimentos' | 'rv' | 'cadastro'
const CLASSES: AssetType[] = ['Ação', 'FII', 'ETF', 'BDR', 'ETF RF']

const INFO = 'rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground'
const ROW = 'flex w-full items-center gap-3 border-t px-4 py-2.5 text-left first:border-t-0'
const Val = ({ cents, prev }: { cents: number; prev: number }) => (
  <span className="flex shrink-0 flex-col items-end font-mono text-sm tabular-nums text-foreground">{formatCents(cents)}<small className="text-2xs text-muted-foreground">era {formatCents(prev)}</small></span>
)
const Group = ({ title, cents, children }: { title: string; cents: number; children: ReactNode }) => (
  <Card className="gap-0 overflow-hidden p-0">
    <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground"><span className="min-w-0 truncate">{title}</span><span className="shrink-0 font-mono whitespace-nowrap tabular-nums">R$ {formatCents(cents)}</span></div>
    {children}
  </Card>
)

const Avatar = ({ b, size = 32 }: { b: Bem; size?: number }) => (
  <span className="inline-grid shrink-0 place-items-center rounded-full text-2xs font-bold tracking-tight text-(--ico) bg-[color-mix(in_srgb,var(--ico)_13%,transparent)] light:text-[color-mix(in_oklab,var(--ico)_58%,#000)] light:bg-[color-mix(in_srgb,var(--ico)_18%,transparent)]" style={{ width: size, height: size, ...ico(classColor(b.assetType)) }} aria-hidden>{b.ticker.slice(0, 4)}</span>
)

const Linha = ({ codigo, titulo, detalhe, cents }: { codigo: string; titulo: string; detalhe: string; cents: number }) => (
  <div className="flex min-w-0 items-center gap-3 border-t py-2 first:border-t-0">
    <Badge variant="outline" className="w-9 shrink-0 font-mono tabular-nums">{codigo}</Badge>
    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm text-foreground">{titulo}</span><span className="truncate text-xs text-muted-foreground">{detalhe}</span></span>
    <Money cents={cents} className="shrink-0 text-sm text-foreground" />
  </div>
)
const pagadoras = (rs: Rendimento[]) => (rs.length === 0 ? 'nada no ano' : rs.length === 1 ? rs[0].name ?? rs[0].tickers.join(', ') : `${rs.length} pagadoras`)
const STATUS_BEM: Record<StatusBem, string> = { ok: 'border-pos/40 text-pos', conferir: 'border-s-duvida/40 text-s-duvida' }

/**
 * Pré-declaração. `embedded`: dentro de "Imposto de Renda", que já tem o título da tela.
 * `onProgresso` recebe o % pronto (a aba mostra). "Copiar pro programa" troca a tela pelo passo a passo, com "Voltar".
 */
type Props = { embedded?: boolean; onProgresso?: (pct: number) => void }

export function Declaracao(props: Props) {
  return useViewMode() === 'simples' ? <DeclaracaoSimples {...props} /> : <DeclaracaoCompleta {...props} />
}

function DeclaracaoCompleta({ embedded = false, onProgresso }: Props) {
  const d = useDeclaracao(onProgresso)
  const { year, error, bens, emissor, issuerOf, brokers, rf, fisicos, rendTodos, porLinha, isento20, mesesIsentos, pend, pendCount, pct, pronto, totalItens, total, totalPrev, darf } = d
  const [tab, setTab] = useState<Tab>('bens')
  const [picked, setPicked] = useState<string | null>(null)
  const [copiando, setCopiando] = useState(false)

  const isentos = rendTodos.filter(r => r.linha === '09' || r.linha === '99' || r.linha === '12').reduce((s, r) => s + r.cents, 0) + isento20
  const exclusiva = rendTodos.filter(r => r.linha === '10' || r.linha === '06')
  const sel = bens.find(b => b.ticker === picked) ?? bens[0]
  const isentosLinhas = [
    { codigo: '09', titulo: 'Lucros e dividendos', detalhe: pagadoras(porLinha('09')), cents: porLinha('09').reduce((s, r) => s + r.cents, 0) },
    { codigo: '20', titulo: 'Ações até R$ 20 mil/mês', detalhe: mesesIsentos ? `${mesesIsentos} ${mesesIsentos === 1 ? 'mês' : 'meses'}` : 'nada no ano', cents: isento20 },
    { codigo: '99', titulo: 'Rendimentos de FII', detalhe: pagadoras(porLinha('99')), cents: porLinha('99').reduce((s, r) => s + r.cents, 0) },
    ...(porLinha('12').length ? [{ codigo: '12', titulo: 'LCI, LCA, CRI e CRA', detalhe: pagadoras(porLinha('12')), cents: porLinha('12').reduce((s, r) => s + r.cents, 0) }] : []),
  ]
  const exclusivosLinhas = [
    { codigo: '10', titulo: 'Juros sobre capital próprio', detalhe: pagadoras(porLinha('10')), cents: porLinha('10').reduce((s, r) => s + r.cents, 0) },
    { codigo: '06', titulo: 'Aplicações financeiras', detalhe: porLinha('06').length ? 'confira com o informe do banco' : 'nada no ano', cents: porLinha('06').reduce((s, r) => s + r.cents, 0) },
  ]
  const todas = [...bens.map(b => `${b.ticker} (${BEM_CODES[b.assetType].grupo}/${BEM_CODES[b.assetType].codigo})\n${discriminacao(b, year, issuerOf(b), brokers)}`),
    ...fisicos.map(({ p }) => `${p.name} (${KIND[p.kind].grupo}/${KIND[p.kind].codigo})\n${irDiscriminacao(p, year)}`)].join('\n\n')
  const tabs: [Tab, string][] = [['bens', 'Bens e Direitos'], ['rendimentos', 'Rendimentos'], ['rv', 'Renda variável'], ['cadastro', 'Cadastro']]
  const yearNav = <AnoNav d={d} onChange={() => setPicked(null)} />
  const copyAll = (bens.length > 0 || fisicos.length > 0) && <CopyButton text={todas} label="Copiar todas as discriminações" what="todas as discriminações" />

  if (copiando) return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">{yearNav}<span className="text-xs text-muted-foreground">Pré-declaração › Copiar pro programa</span></div>
      <CopiarPrograma key={year} passos={d.passos()} onVoltar={() => setCopiando(false)} />
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {embedded
        ? <div className="flex flex-wrap items-center justify-between gap-3">{yearNav}{copyAll}</div>
        : <PageHeader title="Declaração de IR" subtitle={yearNav} actions={copyAll} className="mb-0" />}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">Sua declaração de {year + 1} está {pct}% pronta</span>
            <span className="truncate text-xs text-muted-foreground">{pronto} de {totalItens} itens montados com o que o yield já sabe · bens {formatBRL(total)} em 31/12 (era {formatBRL(totalPrev)})</span>
          </div>
          <Button size="sm" onClick={() => setCopiando(true)}><Copy aria-hidden />Copiar pro programa</Button>
        </CardContent>
        <FichasProntas fichas={d.fichas} />
      </Card>

      <div className="grid grid-cols-1 lg:auto-rows-fr items-stretch gap-4 lg:grid-cols-2">
        <Card className="h-full min-w-0">
          <CardHeader className="flex items-center justify-between gap-2"><CardTitle className="truncate text-sm">Rendimentos isentos</CardTitle><Money cents={isentos} className="text-xs text-muted-foreground" /></CardHeader>
          <CardContent>{isentosLinhas.map(l => <Linha key={l.codigo} {...l} />)}</CardContent>
        </Card>
        <Card className="h-full min-w-0">
          <CardHeader className="flex items-center justify-between gap-2"><CardTitle className="truncate text-sm">Tributação exclusiva</CardTitle><Money cents={exclusiva.reduce((s, r) => s + r.cents, 0)} className="text-xs text-muted-foreground" /></CardHeader>
          <CardContent>
            {exclusivosLinhas.map(l => <Linha key={l.codigo} {...l} />)}
            <div className="flex min-w-0 items-center justify-between gap-3 border-t py-2 text-xs text-muted-foreground"><span className="truncate">DARF pago no ano (renda variável)</span><Money cents={darf} className="shrink-0 text-foreground" /></div>
          </CardContent>
        </Card>
      </div>

      <div className={INFO}>
        <b className="text-foreground">O que entra aqui:</b> ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 (Tesouro Direto, CDB, LCI/LCA, CRI/CRA, debêntures) e os imóveis e veículos de Meus bens.{' '}
        <b className="text-foreground">O que fica de fora:</b> conta corrente e poupança, renda fixa fora da B3 (CDB direto no banco, por exemplo), investimentos no exterior, cripto e previdência (PGBL/VGBL).
        Para esses, use o informe de rendimentos de cada instituição.
      </div>
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {pendCount > 0 && tab !== 'cadastro' && <PendenciaCnpj pend={pend} onCompletar={() => setTab('cadastro')} />}

      <Tabs value={tab} onValueChange={v => setTab(v as Tab)}>
        <div className="max-w-full overflow-x-auto">
          <TabsList aria-label="Partes da declaração" className="max-sm:grid max-sm:h-auto! max-sm:w-full max-sm:grid-cols-2">
            {tabs.map(([t, l]) => <TabsTrigger key={t} value={t}>{l}{t === 'cadastro' && pendCount > 0 && <Badge className="h-4 min-w-4 rounded-full bg-s-duvida px-1 text-2xs text-background">{pendCount}</Badge>}</TabsTrigger>)}
          </TabsList>
        </div>
      </Tabs>

      {tab === 'bens' && (bens.length === 0 && rf.length === 0 && fisicos.length === 0 ? <div className={INFO}>Nenhum ativo em bolsa nem bem cadastrado em 31/12/{year - 1} ou 31/12/{year}.</div> : (
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex h-full min-w-0 flex-col gap-3">
            {CLASSES.map(c => {
              const list = bens.filter(b => b.assetType === c)
              if (!list.length) return null
              return (
                <Group key={c} title={`${BEM_CODES[c].classe} · Grupo ${BEM_CODES[c].grupo} · Código ${BEM_CODES[c].codigo}`} cents={list.reduce((s, b) => s + b.costCents, 0)}>
                  {list.map(b => {
                    const { issuer: i, status } = emissor(b)
                    return (
                      <div key={b.ticker} className={cn(ROW, 'py-1.5', sel?.ticker === b.ticker && 'bg-accent')}>
                        <Badge variant="outline" className="shrink-0 font-mono tabular-nums">{BEM_CODES[c].grupo}·{BEM_CODES[c].codigo}</Badge>
                        <Button variant="ghost" className="h-auto min-w-0 flex-1 cursor-pointer justify-start gap-3 px-1 py-1 text-left font-normal whitespace-normal" aria-pressed={sel?.ticker === b.ticker} onClick={() => setPicked(b.ticker)}>
                          <span className="contents max-sm:hidden"><Avatar b={b} /></span>
                          <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{b.ticker}{b.oldTickers.length > 0 && <span className="font-normal text-muted-foreground"> (antes {b.oldTickers.join(', ')})</span>}</span>
                            <span className="truncate text-xs text-muted-foreground">{i ? <span>{i.name}</span> : <span className="text-s-duvida">CNPJ não cadastrado</span>} <span>· {b.qty > 0 ? `${String(b.qty).replace('.', ',')} ${c === 'Ação' ? 'ações' : 'cotas'}` : `vendida em ${year}`}</span></span></span>
                        </Button>
                        <span className="hidden w-44 shrink-0 items-center justify-end gap-1 font-mono text-xs tabular-nums text-muted-foreground xl:flex">{i ? <><span className="truncate">{i.cnpj}</span><CopyButton text={i.cnpj} what={`CNPJ de ${b.ticker}`} /></> : '—'}</span>
                        <Val cents={b.costCents} prev={b.costPrevCents} />
                        <Badge variant="outline" className={cn('w-16 shrink-0 justify-center', STATUS_BEM[status])}>{status}</Badge>
                      </div>
                    )
                  })}
                </Group>
              )
            })}
            {(Object.keys(RF_CODES) as TipoRf[]).map(t => {
              const list = rf.filter(b => b.tipo === t)
              if (!list.length) return null
              return (
                <Group key={t} title={`${RF_CODES[t].classe} · Grupo ${RF_CODES[t].grupo} · Código ${RF_CODES[t].codigo}`} cents={list.reduce((s, b) => s + b.appliedCents, 0)}>
                  {list.map(b => (
                    <div key={b.key} className={ROW}>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{b.name}</span>
                        <span className="text-xs text-muted-foreground"><span>{b.qty > 0 ? `${String(Math.round(b.qty * 100) / 100).replace('.', ',')} títulos` : `resgatado em ${year}`}</span>{b.partial && <span className="text-s-duvida"> · faltam compras antigas na Movimentação: confira o aplicado</span>}</span></span>
                      <Val cents={b.appliedCents} prev={b.appliedPrevCents} />
                      <CopyButton text={discriminacaoRf(b, year, brokers)} label="Discriminação" what={`discriminação de ${b.name}`} small />
                    </div>
                  ))}
                </Group>
              )
            })}
            {(Object.keys(KIND) as PossessionKind[]).map(k => {
              const list = fisicos.filter(b => b.p.kind === k)
              if (!list.length) return null
              return (
                <Group key={k} title={`${KIND[k].label} · Grupo ${KIND[k].grupo} · Código ${KIND[k].codigo}`} cents={list.reduce((s, b) => s + b.cents, 0)}>
                  {list.map(({ p, cents, prevCents }) => (
                    <div key={p.id} className={ROW}>
                      <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{p.name}</span>
                        <span className="text-xs text-muted-foreground">{p.installmentCents != null ? 'financiado: entrada e parcelas pagas até 31/12' : 'custo de aquisição'}</span></span>
                      <Val cents={cents} prev={prevCents} />
                      <CopyButton text={irDiscriminacao(p, year)} label="Discriminação" what={`discriminação de ${p.name}`} small />
                    </div>
                  ))}
                </Group>
              )
            })}
            {fisicos.length > 0 && <p className="text-xs text-muted-foreground">
              Bens de Meus bens pelo custo de aquisição, não pelo valor de mercado. Financiado entra pelo que foi pago até 31/12 (entrada + parcelas), e o financiamento do próprio bem não vai em Dívidas e Ônus.
              Localização {LOCALIZACAO}. Confira grupo e código no programa da Receita.
            </p>}
            {rf.length > 0 && <p className="text-xs text-muted-foreground">
              Renda fixa pelo valor aplicado ainda em aberto em 31/12 (custo de aquisição), só pelo que a Movimentação da B3 mostra. Localização {LOCALIZACAO}.
              CNPJ: o do emissor ou da instituição, como no informe de rendimentos; no Tesouro Direto pode ficar em branco.
              Debênture incentivada é isenta e vai no código 03 (isentos). Confira grupo e código no programa da Receita.
            </p>}
          </div>
          {sel && (() => {
            const i = issuerOf(sel)
            const text = discriminacao(sel, year, i, brokers)
            // [rótulo, o que copia, o que aparece]: o valor copiado é sempre o real, mesmo com o olhinho ligado
            const fields: [string, string, string][] = [['Grupo / Código', BEM_CODES[sel.assetType].label, ''], ['Localização', LOCALIZACAO, ''], ['CNPJ', i?.cnpj ?? 'não cadastrado', ''], ['Código de negociação', sel.ticker, ''],
              [`Situação 31/12/${year - 1}`, editCents(sel.costPrevCents), formatCents(sel.costPrevCents)], [`Situação 31/12/${year}`, editCents(sel.costCents), formatCents(sel.costCents)]]
            return (
              <Card className="h-full min-w-0 p-4">
                <div className="flex flex-col gap-3 lg:sticky lg:top-4">
                  <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><Avatar b={sel} size={26} /><b className="text-sm text-foreground">{sel.ticker}</b></span><span className="text-xs text-muted-foreground">copie campo a campo</span></div>
                  <div className="flex flex-col">
                    {fields.map(([k, v, shown]) => (
                      <div key={k} className="flex items-center gap-2 border-t py-1.5 text-sm first:border-t-0">
                        <span className="w-32 shrink-0 text-xs text-muted-foreground">{k}</span>
                        <span className={cn('min-w-0 flex-1 truncate font-mono text-foreground', v === 'não cadastrado' && 'font-sans text-s-duvida')}>{shown || v}</span>
                        {v !== 'não cadastrado' && <CopyButton text={v} what={k} />}
                      </div>
                    ))}
                  </div>
                  <div className="rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground">{text}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">custo médio, não valor de mercado</span><CopyButton text={text} label="Copiar discriminação" what="discriminação" primary /></div>
                </div>
              </Card>
            )
          })()}
        </div>
      ))}

      {tab === 'rendimentos' && <Rendimentos rendimentos={rendTodos} isento20={isento20} />}
      {tab === 'rv' && <RendaVariavel rv={d.rv} year={year} />}
      {tab === 'cadastro' && <CadastroDaDeclaracao d={d} />}
    </div>
  )
}
