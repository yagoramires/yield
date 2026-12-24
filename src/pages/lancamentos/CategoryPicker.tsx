import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { fold } from '../../domain/gastos'
import { useData } from '../../state/DataProvider'
import { CategoryIcon } from '../../ui/CategoryIcon'

/**
 * Lista de categorias (cada uma seguida das subs) aberta pelo `trigger`; escolher já salva e fecha.
 * Com `pattern`, mostra "Fazer isso sempre com …", que vira regra.
 */
export function CategoryPicker({ trigger, current, pattern, reach = 0, disabled, onPick }: {
  trigger: ReactNode; current?: string | null; pattern?: string; reach?: number; disabled?: boolean
  onPick(categoryId: string, always: boolean): void
}) {
  const { gastos: { data } } = useData()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [always, setAlways] = useState(false)
  const subsOf = (id: string) => data.categories.filter(c => c.parentId === id)
  const hit = (name: string) => !q.trim() || fold(name).includes(fold(q))
  const rows = data.categories.filter(c => !c.parentId).flatMap(top => {
    const subs = subsOf(top.id).filter(s => hit(s.name) || hit(top.name))
    return hit(top.name) || subs.length ? [{ c: top, sub: false }, ...subs.map(c => ({ c, sub: true }))] : []
  })
  const pick = (id: string) => { setOpen(false); setQ(''); onPick(id, always) }

  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (!o) setQ('') }}>
      <PopoverTrigger asChild disabled={disabled}>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-[min(18rem,calc(100vw-2rem))] p-2" aria-label="Escolher categoria">
        <Input autoFocus placeholder="Buscar categoria" aria-label="Buscar categoria" value={q} onChange={e => setQ(e.target.value)} className="h-8 text-sm" />
        <ScrollArea className="mt-2 h-64">
          <div className="flex flex-col gap-0.5 pr-2">
            {rows.length === 0 && <p className="p-2 text-xs text-muted-foreground">Nenhuma categoria com esse nome.</p>}
            {rows.map(({ c, sub }) => (
              <Button key={c.id} variant="ghost" size="sm" className={cn('h-8 justify-start font-normal', sub && 'pl-8', c.id === current && 'bg-accent font-medium')} onClick={() => pick(c.id)}>
                <CategoryIcon category={c} size={sub ? 14 : 18} bare={sub} />
                <span className="truncate">{c.name}</span>
              </Button>
            ))}
          </div>
        </ScrollArea>
        {pattern && (
          <div className="mt-2 flex items-start gap-2 border-t pt-2">
            <Checkbox id="cat-always" checked={always} onCheckedChange={v => setAlways(v === true)} className="mt-0.5" />
            <Label htmlFor="cat-always" className="text-xs leading-snug font-normal text-muted-foreground">
              Fazer isso sempre com “{pattern}”{reach > 0 && ` (também ${reach === 1 ? 'na 1 compra antiga' : `nas ${reach} compras antigas`})`}
            </Label>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
