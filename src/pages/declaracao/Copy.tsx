import { Check, ChevronLeft, CircleAlert, Copy as CopyIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { itemFeito, type CampoPrograma } from '../../domain/declaracao'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'

const copiar = (text: string): Promise<void> => navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('sem área de transferência'))

/** Botão de copiar: o ícone vira ✓ por 1,5 s. `label` aparece ao lado do ícone quando informado. */
export function CopyButton({ text, label, what, primary, small }: { text: string; label?: string; what: string; primary?: boolean; small?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  const copy = () => { void copiar(text).then(() => setDone(true), () => {}) }
  if (label) return (
    <Button size={small ? 'xs' : 'sm'} variant={primary ? 'default' : 'outline'} className="shrink-0" aria-label={`Copiar ${what}`} onClick={copy}>{done ? <Check aria-hidden /> : <CopyIcon aria-hidden />}{done && !small ? 'Copiado' : label}</Button>
  )
  return (
    <Button variant="ghost" size="icon-xs" className={cn('shrink-0 text-muted-foreground', done && 'text-pos')} aria-label={`Copiar ${what}`} title={`Copiar ${what}`} onClick={copy}>
      {done ? <Check aria-hidden /> : <CopyIcon aria-hidden />}
    </Button>
  )
}

const COLS = ['sm:grid-cols-1', 'sm:grid-cols-2', 'sm:grid-cols-3']
// renda fixa: rendimento sem ticker, o CNPJ não vem do Cadastro
const RF = new Set(['06', '12'])

export interface Passo { id: string; ficha: string; titulo: string; sub: string; codigo: string; campos: CampoPrograma[] }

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
    <Card><CardContent className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Nada para copiar neste ano.</span>{onVoltar && <Button variant="ghost" size="sm" onClick={onVoltar}><ChevronLeft aria-hidden />Voltar</Button>}</CardContent></Card>
  )
  const naFicha = daFicha(item.ficha)
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{prontos} de {passos.length} itens copiados</span>
            <span className="truncate text-xs text-muted-foreground">na mesma ordem das fichas do programa IRPF</span>
          </div>
          <span className="font-mono text-kpi tabular-nums text-foreground">{Math.round((prontos / passos.length) * 100)}%</span>
        </CardContent>
        <CardContent className={cn('grid grid-cols-1 items-stretch gap-4 sm:auto-rows-fr', COLS[fichas.length - 1])}>
          {fichas.map(f => {
            const ps = daFicha(f), ok = ps.filter(feito).length
            return (
              <div key={f} className="flex h-full min-w-0 flex-col justify-end gap-1.5">
                <div className="flex min-w-0 items-center justify-between gap-2 text-xs"><span className="truncate text-muted-foreground">{f}</span><span className="shrink-0 font-mono tabular-nums text-foreground">{ok}/{ps.length}</span></div>
                <Progress value={(ok / ps.length) * 100} aria-label={`${f}: ${ok} de ${ps.length}`} className="h-1.5 bg-muted" />
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* celular: o stepper vira um Select */}
      <Select value={String(pos.i)} onValueChange={v => setPos({ i: Number(v), c: 0 })}>
        <SelectTrigger className="w-full lg:hidden" aria-label="Item"><SelectValue /></SelectTrigger>
        <SelectContent>
          {fichas.map(f => (
            <SelectGroup key={f}>
              <SelectLabel>{f}</SelectLabel>
              {passos.map((p, i) => p.ficha === f && <SelectItem key={p.id} value={String(i)}>{feito(p) ? '✓ ' : ''}{p.titulo}{!feito(p) && pendente(p) ? ' · conferir' : ''}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <Card className="h-full min-w-0 max-lg:hidden">
          <CardContent className="flex flex-col gap-1">
            {fichas.map((f, n) => {
              const ps = daFicha(f), ok = ps.filter(feito).length, atual = f === item.ficha, done = ok === ps.length
              return (
                <div key={f} className="flex min-w-0 flex-col gap-1">
                  <Button variant="ghost" className="h-auto justify-start gap-3 px-2 py-2 text-left font-normal" onClick={() => setPos({ i: passos.indexOf(ps[0]), c: 0 })}>
                    <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold', done ? 'border-pos bg-pos text-background' : atual ? 'border-primary text-primary ring-2 ring-primary/30' : 'text-muted-foreground')}>{done ? <Check className="size-3.5" aria-hidden /> : n + 1}</span>
                    <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{f}</span><span className="font-mono text-xs tabular-nums text-muted-foreground">{ok} de {ps.length}</span></span>
                  </Button>
                  {atual && (
                    <div className="ml-5 flex min-w-0 flex-col border-l pl-3">
                      {ps.map(p => {
                        const i = passos.indexOf(p)
                        return (
                          <Button key={p.id} variant="ghost" size="sm" aria-current={i === pos.i ? 'step' : undefined} className={cn('justify-start gap-2 px-2 font-normal', i === pos.i && 'bg-accent text-foreground')} onClick={() => setPos({ i, c: 0 })}>
                            <span className={cn('size-2 shrink-0 rounded-full', feito(p) ? 'bg-pos' : i === pos.i ? 'bg-primary' : 'bg-muted-foreground/40')} aria-hidden />
                            <span className="min-w-0 flex-1 truncate text-left">{p.titulo}</span>
                            {pendente(p) && <Badge variant="outline" className="shrink-0 border-s-duvida/40 text-s-duvida">conferir</Badge>}
                          </Button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card className="h-full min-w-0">
          <CardContent className="flex flex-col gap-4 lg:sticky lg:top-4">
            <div className="flex min-w-0 items-center gap-3">
              <Badge variant="outline" className="shrink-0 font-mono tabular-nums">{item.codigo}</Badge>
              <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm font-semibold text-foreground">{item.titulo}</span><span className="truncate text-xs text-muted-foreground">{item.sub && `${item.sub} · `}{item.ficha}, item {naFicha.indexOf(item) + 1} de {naFicha.length}</span></span>
            </div>
            <div className="flex flex-col gap-1">
              {item.campos.map((c, n) => {
                const atual = n === pos.c, ok = copiados.has(chave(item, c))
                return (
                  <div key={c.campo} className={cn('flex min-w-0 flex-col gap-1 rounded-md px-3 py-2', atual && 'ring-2 ring-primary')}>
                    <div className="flex min-w-0 items-center gap-3">
                      {ok ? <Check className="size-4 shrink-0 text-pos" role="img" aria-label="copiado" /> : <span className={cn('mx-1 size-2 shrink-0 rounded-full', atual ? 'bg-primary' : 'bg-muted-foreground/40')} aria-hidden />}
                      {/* celular: rótulo em cima do valor */}
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                      <span className="shrink-0 text-xs text-muted-foreground sm:w-40">{c.campo}</span>
                      <span className={cn('min-w-0 flex-1 text-sm text-foreground', c.campo === 'Discriminação' ? 'line-clamp-3' : 'truncate font-mono tabular-nums', !c.valor && 'font-sans text-s-duvida')}>{c.valor || 'não cadastrado'}</span>
                      </span>
                      {c.conferir && c.valor && <Badge variant="outline" className="shrink-0 border-s-duvida/40 text-s-duvida" title="Não confirmado em fonte oficial">conferir</Badge>}
                      {atual
                        ? <Button size="sm" className="shrink-0" disabled={!c.valor} onClick={() => copiarCampo(n)}><CopyIcon aria-hidden />Copiar</Button>
                        : <Button variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground" disabled={!c.valor} aria-label={`Copiar ${c.campo}`} onClick={() => copiarCampo(n)}><CopyIcon aria-hidden /></Button>}
                    </div>
                    {atual && <span className="text-xs text-muted-foreground">cole em: {c.ondeColar}</span>}
                    {atual && c.conferir && (
                      <span className="flex items-center gap-1.5 text-xs text-s-duvida"><CircleAlert className="size-3.5 shrink-0" aria-hidden />{c.valor ? 'Ainda não confirmado em fonte oficial: confira no informe antes de colar' : RF.has(item.codigo) ? 'Sem CNPJ: confira no informe da corretora (Tesouro Direto pode ficar em branco)' : 'Sem CNPJ: cadastre na aba Cadastro ou preencha pelo informe'}</span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <Button variant="ghost" size="sm" disabled={!onVoltar && pos.i === 0} onClick={() => (onVoltar ? onVoltar() : setPos({ i: pos.i - 1, c: 0 }))}><ChevronLeft aria-hidden />Voltar</Button>
              <Button variant="outline" size="sm" onClick={() => avancar(pos.c)}>Próximo</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
