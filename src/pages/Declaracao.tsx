import { Check, CircleAlert, ListChecks } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { BEM_CODES, discriminacao, LOCALIZACAO, type CampoPrograma } from '../domain/declaracao'
import { irDiscriminacao, KIND } from '../domain/bens'
import { useViewMode } from '../ui/mode'
import { DeclaracaoSimples } from './declaracao/Simples'
import { CopiarPrograma, CopyButton, visivel, type Passo } from './declaracao/Copy'
import { RendaVariavel } from './declaracao/Rendimentos'
import { BlocoDaDeclaracao, BotaoCadastro, PendenciaCnpj, TopoDaDeclaracao, useDeclaracao } from './declaracao/useDeclaracao'
import { cn } from '@/lib/utils'
import { CarregandoLinhas } from '@/components/Carregando'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Money } from '@/components/Money'

/** Pré-declaração. `topo`: onde o ano e o cadastro aparecem no cabeçalho de "Imposto de Renda". */
type Props = { topo: HTMLElement | null }

export function Declaracao(props: Props) {
  return useViewMode() === 'simples' ? <DeclaracaoSimples {...props} /> : <DeclaracaoCompleta {...props} />
}

const Nota = ({ children }: { children: ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>

/** Os campos de um item, cada um com o seu botão de copiar. */
const Campos = ({ campos }: { campos: CampoPrograma[] }) => (
  <div className="divide-y pt-1 pb-4">
    {campos.map(c => (
      <div key={c.campo} className="flex items-center gap-3 py-2">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="shrink-0 text-xs text-muted-foreground sm:w-37">{c.campo}</span>
          <span className={cn('min-w-0 flex-1 text-sm font-semibold break-words', !c.valor && 'text-s-duvida')}>{visivel(c) || 'não cadastrado'}</span>
        </span>
        {c.conferir && c.valor && <Badge variant="aviso" title="Não confirmado em fonte oficial">conferir</Badge>}
        {c.valor && <CopyButton text={c.valor} label="Copiar" what={c.campo} small />}
      </div>
    ))}
  </div>
)

const pendente = (p: Passo) => p.campos.some(c => c.conferir || !c.valor)

function DeclaracaoCompleta({ topo }: Props) {
  const d = useDeclaracao()
  const { year, error, bens, issuerOf, brokers, rf, fisicos, porLinha, pend, pendCount } = d
  const [escolhida, setFicha] = useState('Bens e Direitos')
  const [picked, setPicked] = useState<string | null>(null) // item aberto; null abre o primeiro, '' fecha todos
  const [copiando, setCopiando] = useState(false)
  const [cadOpen, setCadOpen] = useState(false)

  const itens = [...d.passos(), ...d.exterior()]
  const daFicha = (f: string) => itens.filter(p => p.ficha === f)
  // o aviso de fora conta os mesmos itens que o ícone de dentro marca; Renda variável não tem itens, vale a conta dos meses
  const fichas = [...d.fichas.map(([nome, f]) => ({ nome, n: f.total, falta: nome === 'Renda variável' ? f.total - f.pronto : daFicha(nome).filter(pendente).length })),
    ...(d.exterior().length ? [{ nome: 'Rendimentos do exterior', n: d.exterior().length, falta: d.exterior().filter(pendente).length }] : [])]
  const ficha = fichas.some(f => f.nome === escolhida) ? escolhida : fichas[0].nome // a do outro ano pode não existir neste
  const lista = daFicha(ficha)
  const aberto = picked === '' || lista.some(p => p.id === picked) ? picked : lista[0]?.id
  const total = lista.reduce((s, p) => s + p.cents, 0)
  const todas = [...bens.map(b => `${b.ticker} (${BEM_CODES[b.assetType].grupo}/${BEM_CODES[b.assetType].codigo})\n${discriminacao(b, year, issuerOf(b), brokers)}`),
    ...fisicos.map(({ p }) => `${p.name} (${KIND[p.kind].grupo}/${KIND[p.kind].codigo})\n${irDiscriminacao(p, year)}`)].join('\n\n')

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <TopoDaDeclaracao d={d} topo={topo} aberto={cadOpen} onAberto={setCadOpen} />
      {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
      <BlocoDaDeclaracao d={d} />
      {pendCount > 0 && <PendenciaCnpj pend={pend} onCompletar={() => setCadOpen(true)} />}

      {d.carregando ? (
        <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card><CarregandoLinhas label="Montando as fichas…" n={4} /></Card>
          <Card><CarregandoLinhas label="Montando os itens…" n={6} /></Card>
        </div>
      ) : copiando ? <CopiarPrograma key={year} passos={d.passos()} onVoltar={() => setCopiando(false)} /> : (
        <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card className="gap-0 lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto">
            <h2 className="mb-1 text-base font-semibold">Fichas do programa</h2>
            {fichas.map((f, i) => (
              <Button key={f.nome} variant="ghost" aria-pressed={f.nome === ficha} onClick={() => { setFicha(f.nome); setPicked(null) }}
                className={cn('-mx-3 h-auto justify-start gap-3 rounded-2xl px-3 py-2.5 text-left', f.nome === ficha && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
                <span className="w-4.5 shrink-0 text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 font-semibold whitespace-normal">{f.nome}</span>
                {f.falta > 0 && <Badge variant="aviso">conferir {f.falta}</Badge>}
                <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">{f.n || 'nada'}</span>
              </Button>
            ))}
            <div className="mt-3 flex flex-col gap-2">
              <Button variant="secondary" onClick={() => setCopiando(true)}><ListChecks aria-hidden />Copiar passo a passo</Button>
              <BotaoCadastro d={d} onClick={() => setCadOpen(true)} className="sm:hidden" />
            </div>
          </Card>

          <Card className="min-w-0 gap-0">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold">{ficha}</h2>
              {lista.length > 0 && <Money plain cents={total} className="font-semibold" />}
            </div>
            {ficha === 'Renda variável' ? <div className="pt-2"><RendaVariavel rv={d.rv} year={year} darf={d.darf} /></div>
              : lista.length === 0 && <p className="py-2 text-sm text-muted-foreground">O yield não tem nada para esta ficha em {year}. Antes de pular, confira os informes dos bancos.</p>}
            {lista.map(p => {
              const on = p.id === aberto, falta = pendente(p)
              return (
                <Fragment key={p.id}>
                  <Button variant="ghost" aria-expanded={on} onClick={() => setPicked(on ? '' : p.id)}
                    className={cn('-mx-3 h-auto justify-start gap-3.5 rounded-2xl px-3 py-2 text-left', on && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
                    <span className={cn('grid size-5 shrink-0 place-items-center rounded-full', falta ? 'bg-aviso text-s-duvida' : 'bg-pos/15 text-pos')}>
                      {falta ? <CircleAlert className="size-3.5" aria-label="conferir" /> : <Check className="size-3" aria-label="pronto" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.titulo}{p.ficha === 'Bens e Direitos' && p.id.startsWith('b|') && `, ${p.sub}`}</span>
                      <span className="block truncate text-xs font-normal text-muted-foreground">{p.detalhe}</span>
                    </span>
                    <Money plain cents={p.cents} className="shrink-0 font-semibold" />
                  </Button>
                  {on && <Campos campos={[...p.campos, ...(p.extras ?? [])]} />}
                </Fragment>
              )
            })}
            <div className="mt-3 flex flex-col gap-3 empty:hidden">
              {ficha === 'Bens e Direitos' && (bens.length > 0 || fisicos.length > 0) && <div><CopyButton text={todas} label="Copiar todas as discriminações" what="todas as discriminações" /></div>}
              {ficha === 'Bens e Direitos' && fisicos.length > 0 && <Nota>
                Bens cadastrados entram pelo custo de aquisição, não pelo valor de mercado. Financiado entra pelo que foi pago até 31/12 (entrada e parcelas), e o financiamento do próprio bem não vai em Dívidas e Ônus.
                Localização {LOCALIZACAO}. Confira grupo e código no programa da Receita.
              </Nota>}
              {ficha === 'Bens e Direitos' && rf.length > 0 && <Nota>
                Renda fixa pelo valor aplicado ainda em aberto em 31/12, só pelo que a Movimentação da B3 mostra. CNPJ: o do emissor ou da instituição, como no informe de rendimentos; no Tesouro Direto pode ficar em branco.
                Debênture incentivada é isenta e vai no código 03 (isentos).
              </Nota>}
              {((ficha === 'Tributação exclusiva' && porLinha('06').length > 0) || (ficha === 'Rendimentos isentos' && porLinha('12').length > 0)) && <Nota>
                Juros de renda fixa como a Movimentação da B3 lista, somados por emissor. Confira no informe de cada instituição o valor e o CNPJ da fonte pagadora; ganho em resgate ou venda também entra nessas linhas e o yield não calcula.
              </Nota>}
              {ficha === 'Rendimentos do exterior' && <Nota>Dividendo de BDR não é isento: entra como rendimento recebido do exterior (carnê-leão no mês do pagamento ou ajuste anual). Confira a ficha no programa da Receita.</Nota>}
            </div>
          </Card>
        </div>
      )}

      <Nota>
        Entram ações, FIIs, ETFs e BDRs na B3, a renda fixa custodiada na B3 (Tesouro Direto, CDB, LCI, LCA, CRI, CRA, debêntures) e os imóveis e veículos de Bens.
        Ficam de fora conta corrente e poupança, renda fixa fora da B3, investimentos no exterior, cripto e previdência: para esses, use o informe de rendimentos de cada instituição.
      </Nota>
    </div>
  )
}
