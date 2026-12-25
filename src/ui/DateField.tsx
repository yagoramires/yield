import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { todayISO as localToday } from '../state/DataProvider'
import { isoToBR, maskBR, monthGrid, parseBR } from './dateText'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

/**
 * Data em dd/mm/aaaa, digitável (as barras entram sozinhas) ou pelo calendário em português.
 * Troca o input type="date" do WebKit, que mostra a data de hoje em cinza com o campo vazio. `value`/`onChange` em ISO ('' = vazio).
 */
export function DateField({ value, onChange, ariaLabel }: { value: string; onChange(iso: string): void; ariaLabel: string }) {
  const [text, setText] = useState(isoToBR(value))
  const [open, setOpen] = useState(false)
  const base = value || localToday()
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 })

  // valor trocado de fora (formulário limpo ou preenchido): o texto acompanha
  useEffect(() => { if (parseBR(text) !== value && !(value === '' && parseBR(text) === null)) setText(isoToBR(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (iso: string) => { setText(isoToBR(iso)); onChange(iso); setOpen(false) }
  const move = (dm: number) => setView(v => { const t = v.y * 12 + v.m + dm; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 } })
  const toggle = (next: boolean) => {
    if (next) { const b = value || localToday(); setView({ y: Number(b.slice(0, 4)), m: Number(b.slice(5, 7)) - 1 }) }
    setOpen(next)
  }
  const today = localToday()

  const nav = 'size-7 text-muted-foreground'

  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverAnchor asChild>
        <div className="relative inline-flex w-fit items-center">
          <Input className="h-8 w-34 pr-8 text-xs tabular-nums" aria-label={ariaLabel} placeholder="dd/mm/aaaa" inputMode="numeric" value={text}
            onChange={e => { const t = maskBR(e.target.value); setText(t); onChange(parseBR(t) ?? '') }} />
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon-xs" className="absolute right-1 text-muted-foreground" aria-label={`Abrir calendário de ${ariaLabel}`}><CalendarDays aria-hidden /></Button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-64 p-2.5" aria-label={`Calendário de ${ariaLabel}`}>
        <div className="mb-2 flex items-center gap-0.5">
          <Button type="button" variant="ghost" size="icon-xs" className={nav} aria-label="Ano anterior" onClick={() => move(-12)}><ChevronsLeft aria-hidden /></Button>
          <Button type="button" variant="ghost" size="icon-xs" className={nav} aria-label="Mês anterior" onClick={() => move(-1)}><ChevronLeft aria-hidden /></Button>
          <b className="flex-1 text-center text-sm font-semibold text-foreground">{MONTHS[view.m]} {view.y}</b>
          <Button type="button" variant="ghost" size="icon-xs" className={nav} aria-label="Próximo mês" onClick={() => move(1)}><ChevronRight aria-hidden /></Button>
          <Button type="button" variant="ghost" size="icon-xs" className={nav} aria-label="Próximo ano" onClick={() => move(12)}><ChevronsRight aria-hidden /></Button>
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {WEEK.map((w, i) => <span key={i} className="pb-1 text-center text-2xs text-muted-foreground">{w}</span>)}
          <ToggleGroup type="multiple" value={[value]} rovingFocus={false} className="contents">
          {monthGrid(view.y, view.m).map(d => (
            <ToggleGroupItem key={d.iso} value={d.iso} aria-label={isoToBR(d.iso)}
              className={cn('h-7.5 px-0 text-xs font-normal tabular-nums hover:bg-accent hover:text-foreground data-[spacing=0]:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                !d.inMonth && 'text-muted-foreground/60', d.iso === today && 'ring-1 ring-muted-foreground ring-inset',
                d.iso === value && 'font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90')}
              onClick={() => pick(d.iso)}>{Number(d.iso.slice(8))}</ToggleGroupItem>
          ))}
          </ToggleGroup>
        </div>
        <div className="mt-2 flex justify-between border-t pt-2">
          <Button type="button" variant="link" size="xs" onClick={() => pick(today)}>Hoje</Button>
          <Button type="button" variant="link" size="xs" onClick={() => { setText(''); onChange(''); setOpen(false) }}>Limpar</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
