import { MoreHorizontal, Plus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { deleteCategory, deleteRule, saveCategory, saveRule, setCategoryParent, setCategoryPlanKind, updateCategory } from '../../db/gastosRepo'
import { PLAN_KINDS, type PlanCategory, type PlanKind } from '../../domain/categoriaPlano'
import { normalizeDescription } from '../../domain/gastos'
import { useData } from '../../state/DataProvider'
import { categoryLook, COLOR_CHOICES, ICON_CHOICES, IconGlyph } from '../../ui/CategoryIcon'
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
type Confirm = { title: string; text: ReactNode; label: string; run(): Promise<unknown> }

/** Painel da categoria escolhida na árvore: nome e cor, como entra no plano, subcategorias com regras e excluir. */
export function CategoriaPanel({ category, counts, onDeleted }: { category: PlanCategory; counts: Map<string, number>; onDeleted(): void }) {
  const { db, reload, gastos: { data } } = useData()
  const { kindOf } = useCats()
  const look = categoryLook(category)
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
    await updateCategory(db, category.id, { name: n, icon: f.icon !== undefined ? f.icon : category.icon, color: f.color !== undefined ? f.color : category.color, countsAsSpending: category.countsAsSpending })
  })
  // nas do usuário "conta como gasto" acompanha o plano; nas padrão o app decide pelo id e o plano faz o resto
  const setKind = (k: PlanKind | null) => run('Não foi possível mudar o plano', async () => {
    await setCategoryPlanKind(db, category.id, k)
    if (!category.builtin && k) await updateCategory(db, category.id, { name: category.name, icon: category.icon, color: category.color, countsAsSpending: k === 'fixo' || k === 'variavel' })
  })
  const addSub = async () => {
    const ok = await run('Não foi possível criar a subcategoria', async () => {
      const id = await saveCategory(db, validateCategoryName(newSub ?? '', data.categories), category.countsAsSpending, { icon: category.icon, color: category.color })
      await setCategoryParent(db, id, category.id)
    })
    if (ok) setNewSub(null)
  }
  const impact = deleteImpact(category.id, data.rules, data.overrides)

  const ruleRow = (c: PlanCategory, title: ReactNode, menu?: ReactNode) => (
    <div key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
      <div className="min-w-0 sm:w-40 sm:shrink-0">
        <div className="truncate text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{plural(counts.get(c.id) ?? 0, 'compra', 'compras')}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {data.rules.filter(r => r.categoryId === c.id).map(r => (
          <Badge key={r.id} variant="outline" className="gap-1 font-mono text-xs font-normal">
            {r.pattern}
            <Button variant="ghost" size="icon-xs" className="size-4" aria-label={`Apagar a regra ${r.pattern}`} disabled={busy} onClick={() => void run('Não foi possível apagar a regra', () => deleteRule(db, r.id))}><X aria-hidden /></Button>
          </Badge>
        ))}
        <AddRule disabled={busy} onAdd={p => run('Não foi possível salvar a regra', () => saveRule(db, p, c.id))} />
      </div>
      {menu}
    </div>
  )

  return (
    <Card className="h-full min-w-0 gap-0 p-4">
      <ScrollArea className="min-h-0 flex-1">
      <div className="flex items-center gap-3">
        <IconGlyph name={look.icon} color={look.color} size={32} />
        <Input aria-label="Nome da categoria" value={name} onChange={e => setName(e.target.value)} disabled={busy}
          onBlur={() => { if (name.trim() !== category.name) void save({ name }).then(ok => { if (!ok) setName(category.name) }) }}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} className="h-9 border-transparent bg-transparent text-base font-semibold shadow-none dark:bg-transparent" />
        <Popover>
          <PopoverTrigger asChild><Button variant="ghost" size="sm" className="shrink-0 text-xs">Cor e ícone</Button></PopoverTrigger>
          <PopoverContent align="end" className="w-64">
            <div className="grid grid-cols-7 gap-1">
              {ICON_CHOICES.map(n => (
                <Button key={n} variant={n === look.icon ? 'secondary' : 'ghost'} size="icon-sm" aria-label={`Ícone ${n}`} aria-pressed={n === look.icon} onClick={() => void save({ icon: n })}>
                  <IconGlyph name={n} color={n === look.icon ? look.color : 'currentColor'} size={14} bare />
                </Button>
              ))}
            </div>
            <Separator className="my-2" />
            <div className="flex flex-wrap gap-1.5">
              {COLOR_CHOICES.map(c => (
                <Button key={c} variant="ghost" size="icon-xs" className={cn('rounded-full', c === look.color && 'ring-2 ring-ring')} style={{ background: c }} aria-label={`Cor ${c}`} aria-pressed={c === look.color} onClick={() => void save({ color: c })} />
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">No plano do mês entra como</span>
        {kind === 'entrada' ? <p className="text-sm">Entrada: dinheiro que entrou no mês.</p> : <>
          <ToggleGroup type="single" variant="outline" value={kind} disabled={busy} onValueChange={v => v && v !== kind && void setKind(v as PlanKind)} aria-label="No plano do mês entra como" className="flex w-full flex-wrap sm:w-fit">
            {PLAN_KINDS.map(k => <ToggleGroupItem key={k.value} value={k.value} className="flex-1 px-3 text-xs data-[state=on]:bg-primary/15 data-[state=on]:font-medium data-[state=on]:text-foreground sm:flex-none">{k.label}</ToggleGroupItem>)}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {KIND_HELP[kind]}{' '}
            {category.planKind ? <Button variant="link" size="xs" className="h-auto p-0 text-xs" disabled={busy} onClick={() => void setKind(null)}>voltar ao automático</Button> : <span>(automático)</span>}
          </p>
        </>}
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-2 border-b pb-2">
        <span className="text-xs font-medium text-muted-foreground">Subcategorias e regras</span>
        <span className="text-2xs text-muted-foreground max-sm:hidden">a regra procura o texto na descrição da compra</span>
      </div>
      <div className="divide-y">
        {(subs.length === 0 || data.rules.some(r => r.categoryId === category.id)) && ruleRow(category, subs.length ? `${category.name} (direto)` : category.name)}
        {subs.map(s => ruleRow(s, s.name, (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="self-end sm:self-auto" aria-label={`Mais ações de ${s.name}`}><MoreHorizontal aria-hidden /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void run('Não foi possível mover', () => setCategoryParent(db, s.id, null))}>Tirar de {category.name}</DropdownMenuItem>
              {!s.builtin && <DropdownMenuItem variant="destructive" onSelect={() => setConfirm({
                title: `Excluir ${s.name}?`, label: 'Excluir',
                text: `As compras escolhidas à mão e as regras dela vão para ${category.name}.`,
                run: () => deleteCategory(db, s.id, category.id),
              })}>Excluir</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )))}
      </div>
      {newSub === null
        ? <Button variant="ghost" size="sm" className="mt-1 w-fit px-1 text-primary hover:text-primary" disabled={busy} onClick={() => setNewSub('')}><Plus aria-hidden />Nova subcategoria</Button>
        : (
          <div className="mt-2 flex gap-2">
            <Input autoFocus placeholder="Nome da subcategoria" aria-label="Nome da subcategoria" value={newSub} onChange={e => setNewSub(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') void addSub(); if (e.key === 'Escape') setNewSub(null) }} className="h-8" />
            <Button size="sm" disabled={busy} onClick={() => void addSub()}>Criar</Button>
            <Button size="sm" variant="ghost" onClick={() => setNewSub(null)}>Cancelar</Button>
          </div>
        )}
      {subs.length === 0 && kind !== 'entrada' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Virar subcategoria de
          <Select small ariaLabel="Virar subcategoria de" value="" options={[{ value: '', label: '— nenhuma —' }, ...tops.map(c => ({ value: c.id, label: c.name }))]}
            onChange={v => void run('Não foi possível mover', () => setCategoryParent(db, category.id, v || null))} />
        </div>
      )}

      {error && <div role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs">{error}</div>}
      <Separator className="mt-4 mb-3" />
      {category.builtin ? <p className="text-xs text-muted-foreground">Categoria padrão: não pode ser excluída.</p> : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" className="px-1 text-destructive hover:text-destructive" disabled={busy} onClick={() => setConfirm({
            title: `Excluir ${category.name}?`, label: 'Excluir', run: () => deleteCategory(db, category.id, moveTo || null),
            text: impact.overrides + impact.rules === 0 ? 'Ela não tem compras escolhidas à mão nem regras.' : 'As compras escolhidas à mão e as regras vão para a categoria escolhida abaixo.',
          })}>Excluir categoria</Button>
          <span className="text-xs text-muted-foreground">{subs.length ? 'as subcategorias viram categorias' : `${plural(counts.get(category.id) ?? 0, 'compra volta', 'compras voltam')} pra outra categoria`}</span>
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
            <AlertDialogAction variant="destructive" onClick={() => { const c = confirm; setConfirm(null); if (c) void run('Não foi possível excluir', c.run).then(ok => { if (ok && c.title === `Excluir ${category.name}?`) onDeleted() }) }}>{confirm?.label}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </ScrollArea>
    </Card>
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
      <PopoverTrigger asChild><Button variant="outline" size="xs" className="h-6 border-dashed text-xs font-normal text-muted-foreground" disabled={disabled}>+ regra</Button></PopoverTrigger>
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
