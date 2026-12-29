import { Check, ChevronLeft, CircleAlert, Copy as CopyIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { itemFeito, type CampoPrograma } from '../../domain/declaracao'
import { isMasked } from '../../domain/money'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Barra } from '@/components/Barra'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'

const copiar = (text: string): Promise<void> => navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('sem área de transferência'))

/** Botão de copiar: o ícone vira ✓ por 1,5 s. `label` aparece ao lado do ícone quando informado. */
export function CopyButton({ text, label, what, small }: { text: string; label?: string; what: string; small?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  const copy = () => { void copiar(text).then(() => setDone(true), () => {}) }
  if (label) return (
    <Button size={small ? 'sm' : 'default'} variant="outline" className="shrink-0" aria-label={`Copiar ${what}`} onClick={copy}>{done ? <Check aria-hidden /> : <CopyIcon aria-hidden />}{small ? <span className="max-sm:hidden">{label}</span> : done ? 'Copiado' : label}</Button>
  )
  return (
    <Button variant="ghost" size="icon-xs" className={cn('shrink-0 text-muted-foreground', done && 'text-pos')} aria-label={`Copiar ${what}`} title={`Copiar ${what}`} onClick={copy}>
      {done ? <Check aria-hidden /> : <CopyIcon aria-hidden />}
    </Button>
  )
}

/** O valor como aparece na tela: com o olhinho ligado o dinheiro some; o copiado é sempre o de verdade. */
export const visivel = (c: CampoPrograma) => (!isMasked() ? c.valor : /^(Situação|Valor)/.test(c.campo) ? '•••••' : c.valor.replace(/R\$\s?[\d.,]*\d/g, 'R$ •••••'))

// renda fixa: rendimento sem ticker, o CNPJ não vem do Cadastro
const RF = new Set(['06', '12'])

export interface Passo { id: string; ficha: string; titulo: string; sub: string; codigo: string; campos: CampoPrograma[]
  /** valor em 31/12 ou no ano, e a linha de apoio na lista da ficha */ cents: number; detalhe: string
  /** campos que o passo a passo não pede, mas a ficha tem */ extras?: CampoPrograma[] }

/**
 * "Copiar pro programa": os itens na ordem das fichas, um campo por vez. Copiar marca o campo e passa ao próximo;
 * o último campo passa ao próximo item. Campo vazio (sem CNPJ) não se copia: "Próximo" pula.
 */
export function CopiarPrograma({ passos, onVoltar }: { passos: Passo[]; onVoltar?: () => void }) {
  const [pos, setPos] = useState({ i: 0, c: 0 })
  const [copiados, setCopiados] = useState<Set<string>>(new Set())
  const fichas = [...new Set(passos.map(p => p.ficha))]
  const chave = (p: Passo, c: CampoPrograma) => `${p.id}|${c.campo}`
  const feito = (p: Passo) => itemFeito(p.id, p.campos, copiados)
  const pendente = (p: Passo) => p.campos.some(c => c.conferir || !c.valor)
  const item = passos[Math.min(pos.i, passos.length - 1)]
  // no último campo do último item, fica nele
  const avancar = (c: number) => setPos(c + 1 < item.campos.length ? { i: pos.i, c: c + 1 } : pos.i + 1 < passos.length ? { i: pos.i + 1, c: 0 } : { i: pos.i, c })
  const copiarCampo = (c: number) => {
    void copiar(item.campos[c].valor).then(() => { setCopiados(s => new Set(s).add(chave(item, item.campos[c]))); avancar(c) }, () => {})
  }
  const prontos = passos.filter(feito).length
  const daFicha = (f: string) => passos.filter(p => p.ficha === f)

  if (!item) return (
    <Card className="flex-row flex-wrap items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Nada para copiar neste ano.</span>{onVoltar && <Button variant="outline" onClick={onVoltar}><ChevronLeft aria-hidden />Voltar</Button>}</Card>
  )
  const naFicha = daFicha(item.ficha)
  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <Card className="gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{prontos} de {passos.length} itens copiados</h2>
          {onVoltar && <Button variant="outline" size="sm" onClick={onVoltar}><ChevronLeft aria-hidden />Voltar</Button>}
        </div>
        <Barra real={prontos} plan={passos.length} label="Itens copiados" />
        <p className="text-xs text-muted-foreground">Na mesma ordem das fichas do programa IRPF.</p>
      </Card>

      {/* celular e tablet: a lista vira um Select */}
      <Select value={String(pos.i)} onValueChange={v => setPos({ i: Number(v), c: 0 })}>
        <SelectTrigger className="w-full bg-card lg:hidden" aria-label="Item"><SelectValue /></SelectTrigger>
        <SelectContent>
          {fichas.map(f => (
            <SelectGroup key={f}>
              <SelectLabel>{f}</SelectLabel>
              {passos.map((p, i) => p.ficha === f && <SelectItem key={p.id} value={String(i)}>{feito(p) ? '✓ ' : ''}{p.titulo}{!feito(p) && pendente(p) ? ', conferir' : ''}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <div className="grid items-start gap-4.5 md:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="gap-0 max-lg:hidden">
          {fichas.map((f, n) => {
            const ps = daFicha(f), ok = ps.filter(feito).length, atual = f === item.ficha
            return (
              <div key={f} className="flex min-w-0 flex-col">
                <Button variant="ghost" className="-mx-3 h-auto justify-start gap-3 rounded-2xl px-3 py-2.5 text-left" aria-expanded={atual} onClick={() => setPos({ i: passos.indexOf(ps[0]), c: 0 })}>
                  <span className="w-4.5 shrink-0 text-muted-foreground tabular-nums">{ok === ps.length ? <Check className="size-4 text-pos" aria-label="ficha copiada" /> : n + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{f}</span>
                  <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">{ok} de {ps.length}</span>
                </Button>
                {atual && ps.map(p => {
                  const i = passos.indexOf(p), on = i === pos.i
                  return (
                    <Button key={p.id} variant="ghost" aria-current={on ? 'step' : undefined} className={cn('-mx-3 h-auto justify-start gap-2.5 rounded-2xl py-2 pr-3 pl-10.5 text-left font-normal', on && 'bg-muted hover:bg-muted dark:hover:bg-muted')} onClick={() => setPos({ i, c: 0 })}>
                      <span className="min-w-0 flex-1 truncate">{p.titulo}</span>
                      {feito(p) ? <Check className="size-4 text-pos" aria-label="copiado" /> : pendente(p) && <Badge variant="aviso">conferir</Badge>}
                    </Button>
                  )
                })}
              </div>
            )
          })}
        </Card>

        <Card className="min-w-0 gap-4 lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)] lg:overflow-y-auto">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{item.titulo}</h2>
            <p className="text-xs text-muted-foreground">{item.sub && `${item.sub}, `}código {item.codigo.replace('·', ' / ')}. {item.ficha}, item {naFicha.indexOf(item) + 1} de {naFicha.length}.</p>
          </div>
          <div className="flex flex-col">
            {item.campos.map((c, n) => {
              const atual = n === pos.c, ok = copiados.has(chave(item, c))
              return (
                <div key={c.campo} className={cn('-mx-3 flex min-w-0 flex-col gap-1 rounded-2xl px-3 py-2.5', atual && 'bg-muted')}>
                  <div className="flex min-w-0 items-center gap-3">
                    {/* celular: rótulo em cima do valor */}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:w-36">{c.campo}{ok && <Check className="size-3.5 shrink-0 text-pos" role="img" aria-label="copiado" />}</span>
                      <span className={cn('min-w-0 flex-1 text-sm font-semibold', c.campo === 'Discriminação' ? 'line-clamp-3' : 'truncate', !c.valor && 'text-s-duvida')}>{visivel(c) || 'não cadastrado'}</span>
                    </span>
                    {c.conferir && c.valor && <Badge variant="aviso" title="Não confirmado em fonte oficial">conferir</Badge>}
                    <Button variant={atual ? 'default' : 'outline'} size="sm" className="shrink-0" disabled={!c.valor} aria-label={`Copiar ${c.campo}`} onClick={() => copiarCampo(n)}><CopyIcon aria-hidden /><span className="max-sm:hidden">Copiar</span></Button>
                  </div>
                  {atual && <span className="text-xs text-muted-foreground">Cole em {c.ondeColar}</span>}
                  {atual && c.conferir && (
                    <span className="flex items-center gap-1.5 text-xs text-s-duvida"><CircleAlert className="size-3.5 shrink-0" aria-hidden />{c.valor ? 'Ainda não confirmado em fonte oficial: confira no informe antes de colar' : RF.has(item.codigo) ? 'Sem CNPJ: confira no informe da corretora (Tesouro Direto pode ficar em branco)' : 'Sem CNPJ: complete em Cadastro e CNPJs ou preencha pelo informe'}</span>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" disabled={pos.i === 0} onClick={() => setPos({ i: pos.i - 1, c: 0 })}><ChevronLeft aria-hidden />Anterior</Button>
            <Button variant="outline" onClick={() => avancar(pos.c)}>Próximo</Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
