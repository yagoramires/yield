import { MoreHorizontal, Plus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { PLAN_KINDS, type PlanCategory, type PlanKind } from '../../domain/categoriaPlano'
import { normalizeDescription } from '../../domain/gastos'
import { useData } from '../../state/DataProvider'
import { categoryLook, ICON_CHOICES, IconGlyph } from '../../ui/CategoryIcon'
import { TINT, tom } from '../../ui/palette'
import { Select } from '../../ui/Select'
import { useCats } from '../lancamentos/cats'
import { deleteImpact, validateCategoryName } from './build'
import { errText, plural } from '../../domain/text'

const KIND_HELP: Record<PlanKind, string> = {
  fixo: 'Fixo: entra no plano pelo valor que se repete todo mês.',
  variavel: 'Variável: o plano usa a média dos últimos 3 meses como limite.',
  guardado: 'Guardado: sai dos gastos do mês e entra no Guardado do plano.',
  fora: 'Fora do plano: aparece nos lançamentos, mas não entra no plano nem nos gastos.',
}
const COR: Record<keyof typeof TINT, string> = { azul: 'azul', verde: 'verde', rosa: 'rosa', turquesa: 'turquesa', ambar: 'âmbar', violeta: 'violeta', areia: 'areia', coral: 'coral', cinza: 'cinza' }
type Confirm = { title: string; text: ReactNode; label: string; run(moveTo: string | null): Promise<unknown> }

/** Painel da categoria escolhida na árvore: nome e cor, como entra no plano, subcategorias com regras e excluir. */
export function CategoriaPanel({ category, counts, onDeleted }: { category: PlanCategory; counts: Map<string, number>; onDeleted(): void }) {
  const { api, reload, gastos: { data } } = useData()
  const { kindOf } = useCats()
  const look = categoryLook(category)
  // as categorias padrão têm cor própria no tema; as criadas pelo usuário começam no cinza
  const padrao = categoryLook({ ...category, color: null })
  const [name, setName] = useState(category.name)
  const [newSub, setNewSub] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [moveTo, setMoveTo] = useState(category.id === 'outros' ? '' : 'outros')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const subs = data.categories.filter(c => c.parentId === category.id)
  const kind = kindOf(category)
  const tops = data.categories.filter(c => !c.parentId && c.id !== category.id)

  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn(); await reload(); setError(null); return true } catch (e) { setError(`${what}: ${errText(e)}`); return false } finally { setBusy(false) }
  }
  const save = (f: Partial<{ name: string; icon: string | null; color: string | null }>) => run('Não foi possível salvar a categoria', async () => {
    const n = f.name !== undefined ? validateCategoryName(f.name, data.categories, category.id) : category.name
    await api.gastosRepo.updateCategory(category.id, { name: n, icon: f.icon !== undefined ? f.icon : category.icon, color: f.color !== undefined ? f.color : category.color, countsAsSpending: category.countsAsSpending })
  })
  // nas do usuário "conta como gasto" acompanha o plano; nas padrão o app decide pelo id e o plano faz o resto
  const setKind = (k: PlanKind | null) => run('Não foi possível mudar o plano', async () => {
    await api.gastosRepo.setCategoryPlanKind(category.id, k)
    if (!category.builtin && k) await api.gastosRepo.updateCategory(category.id, { name: category.name, icon: category.icon, color: category.color, countsAsSpending: k === 'fixo' || k === 'variavel' })
  })
  const addSub = async () => {
    const ok = await run('Não foi possível criar a subcategoria', async () => {
      const id = await api.gastosRepo.saveCategory(validateCategoryName(newSub ?? '', data.categories), category.countsAsSpending, { icon: category.icon, color: category.color })
      await api.gastosRepo.setCategoryParent(id, category.id)
    })
    if (ok) setNewSub(null)
  }
  const impact = deleteImpact(category.id, data.rules, data.overrides)

  const bolinha = (key: string, label: string, bg: string, on: boolean, value: string | null) => (
    <Button key={key} variant="ghost" size="icon-xs" className={cn('size-6.5 rounded-full hover:opacity-80', on && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')} style={{ background: bg }} aria-label={label} title={label} aria-pressed={on} disabled={busy} onClick={() => void save({ color: value })} />
  )
  const ruleRow = (c: PlanCategory, title: ReactNode, menu?: ReactNode) => (
    <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="min-w-32 flex-1">
        <div className="truncate text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted-foreground">{counts.get(c.id) ? plural(counts.get(c.id)!, 'compra', 'compras') : 'nenhuma compra'}</div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:justify-end">
        {data.rules.filter(r => r.categoryId === c.id).map(r => (
          <Badge key={r.id} variant="secondary" className="gap-1">
            {r.pattern}
            <Button variant="ghost" size="icon-xs" className="-mr-1 size-4" aria-label={`Apagar a regra ${r.pattern}`} disabled={busy} onClick={() => void run('Não foi possível apagar a regra', () => api.gastosRepo.deleteRule(r.id))}><X aria-hidden /></Button>
          </Badge>
        ))}
        <AddRule disabled={busy} onAdd={p => run('Não foi possível salvar a regra', () => api.gastosRepo.saveRule(p, c.id))} />
        {menu}
      </div>
    </div>
  )

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex items-center gap-3">
        <IconGlyph name={look.icon} color={look.tone} />
        <Input aria-label="Nome da categoria" value={name} onChange={e => setName(e.target.value)} disabled={busy}
          onBlur={() => { if (name.trim() !== category.name) void save({ name }).then(ok => { if (!ok) setName(category.name) }) }}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} className="-ml-2 border-transparent bg-transparent px-2 text-xl font-semibold shadow-none hover:border-input md:text-xl dark:bg-transparent" />
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-xs text-muted-foreground">Cor e ícone</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {padrao.tone.startsWith('var(--cat-') && bolinha('padrao', 'Cor padrão', padrao.tone, !category.color, null)}
          {(Object.keys(TINT) as (keyof typeof TINT)[]).map(k => bolinha(k, `Cor ${COR[k]}`, tom(TINT[k]), category.color ? TINT[k] === look.color : !padrao.tone.startsWith('var(--cat-') && TINT[k] === look.color, TINT[k]))}
          <Popover>
            <PopoverTrigger asChild><Button variant="outline" size="sm" className="ml-1.5"><IconGlyph name={look.icon} color="currentColor" size={16} bare />Trocar ícone</Button></PopoverTrigger>
            <PopoverContent align="start" className="w-64">
              <div className="grid grid-cols-7 gap-1">
                {ICON_CHOICES.map(n => (
                  <Button key={n} variant={n === look.icon ? 'secondary' : 'ghost'} size="icon-sm" aria-label={`Ícone ${n}`} aria-pressed={n === look.icon} onClick={() => void save({ icon: n })}>
                    <IconGlyph name={n} color={n === look.icon ? look.tone : 'currentColor'} size={14} bare />
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-xs text-muted-foreground">No plano do mês entra como</span>
        {kind === 'entrada' ? <p className="text-sm">Entrada: dinheiro que entrou no mês.</p> : <>
          <ToggleGroup type="single" variant="outline" value={kind} disabled={busy} onValueChange={v => v && v !== kind && void setKind(v as PlanKind)} aria-label="No plano do mês entra como" className="max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:rounded-2xl!">
            {PLAN_KINDS.map(k => <ToggleGroupItem key={k.value} value={k.value} className="h-7.5 px-2.5 sm:px-3.5">{k.label}</ToggleGroupItem>)}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {KIND_HELP[kind]}{' '}
            {category.planKind ? <Button variant="link" size="xs" className="h-auto p-0 text-xs" disabled={busy} onClick={() => void setKind(null)}>voltar ao automático</Button> : <span>(automático)</span>}
          </p>
        </>}
      </div>

      <div>
        <p className="text-xs text-muted-foreground">Subcategorias e regras<span className="max-sm:hidden">: a regra procura o texto na descrição da compra</span></p>
        <div className="mt-1 divide-y">
          {(subs.length === 0 || data.rules.some(r => r.categoryId === category.id)) && ruleRow(category, `${category.name}, direto`)}
          {subs.map(s => ruleRow(s, s.name, (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Mais ações de ${s.name}`}><MoreHorizontal aria-hidden /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void run('Não foi possível mover', () => api.gastosRepo.setCategoryParent(s.id, null))}>Tirar de {category.name}</DropdownMenuItem>
                {!s.builtin && <DropdownMenuItem variant="destructive" onSelect={() => setConfirm({
                  title: `Excluir ${s.name}?`, label: 'Excluir',
                  text: `As compras escolhidas à mão e as regras dela vão para ${category.name}.`,
                  run: () => api.gastosRepo.deleteCategory(s.id, category.id),
                })}>Excluir</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          )))}
        </div>
      </div>

      {subs.length === 0 && kind !== 'entrada' && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Virar subcategoria de
          <Select small ariaLabel="Virar subcategoria de" value="" options={[{ value: '', label: '— nenhuma —' }, ...tops.map(c => ({ value: c.id, label: c.name }))]}
            onChange={v => void run('Não foi possível mover', () => api.gastosRepo.setCategoryParent(category.id, v || null))} />
        </div>
      )}
      {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-xs">{error}</div>}

      {newSub !== null ? (
        <div className="flex gap-2">
          <Input autoFocus placeholder="Nome da subcategoria" aria-label="Nome da subcategoria" value={newSub} onChange={e => setNewSub(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void addSub(); if (e.key === 'Escape') setNewSub(null) }} />
          <Button disabled={busy} onClick={() => void addSub()}>Criar</Button>
          <Button variant="ghost" onClick={() => setNewSub(null)}>Cancelar</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setNewSub('')}><Plus aria-hidden />Nova subcategoria</Button>
          {category.builtin ? <span className="text-xs text-muted-foreground">Categoria padrão, não pode ser excluída.</span> : <>
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => setConfirm({
              title: `Excluir ${category.name}?`, label: 'Excluir', run: to => api.gastosRepo.deleteCategory(category.id, to),
              text: impact.overrides + impact.rules === 0 ? 'Ela não tem compras escolhidas à mão nem regras.' : 'As compras escolhidas à mão e as regras vão para a categoria escolhida abaixo.',
            })}>Excluir categoria</Button>
            <span className="text-xs text-muted-foreground">{subs.length ? 'as subcategorias viram categorias' : `${plural(counts.get(category.id) ?? 0, 'compra volta', 'compras voltam')} pra outra categoria`}</span>
          </>}
        </div>
      )}

      <AlertDialog open={!!confirm} onOpenChange={o => { if (!o) setConfirm(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          {confirm?.title === `Excluir ${category.name}?` && impact.overrides + impact.rules > 0 && (
            <Select ariaLabel="Mover para" value={moveTo} onChange={setMoveTo} options={[...data.categories.filter(c => c.id !== category.id && c.parentId !== category.id).map(c => ({ value: c.id, label: c.name })), { value: '', label: 'Sem categoria' }]} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { const c = confirm; setConfirm(null); if (c) void run('Não foi possível excluir', () => c.run(moveTo || null)).then(ok => { if (ok && c.title === `Excluir ${category.name}?`) onDeleted() }) }}>{confirm?.label}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** "+ regra": um campo pequeno que grava o trecho normalizado. */
function AddRule({ disabled, onAdd }: { disabled: boolean; onAdd(pattern: string): Promise<boolean> }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const p = normalizeDescription(text)
  const add = async () => { if (p && await onAdd(p)) { setText(''); setOpen(false) } }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="ghost" size="sm" disabled={disabled}><Plus aria-hidden />Regra</Button></PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <div className="flex gap-2">
          <Input autoFocus placeholder="descrição contém…" aria-label="Descrição contém" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && void add()} className="h-8 font-mono text-xs" />
          <Button size="sm" disabled={!p || disabled} onClick={() => void add()}>Adicionar</Button>
        </div>
        {text && !p && <p className="mt-1 text-xs text-muted-foreground">Use letras: números e símbolos são ignorados.</p>}
      </PopoverContent>
    </Popover>
  )
}
