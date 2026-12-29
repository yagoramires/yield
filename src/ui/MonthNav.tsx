import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { addMonths } from '../domain/money'
import type { Month } from '../domain/types'

const SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const label = (m: Month) => { const n = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 15)).toLocaleString('pt-BR', { month: 'long', timeZone: 'UTC' }); return `${n[0].toUpperCase()}${n.slice(1)} ${m.slice(0, 4)}` }
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

/** Mês do cabeçalho: setas para o anterior e o próximo, e o nome do mês abre a grade do ano para pular direto. */
export function MonthNav({ month, onChange, disabled, min = '', max = '9999-12' }: { month: Month; onChange(m: Month): void; disabled?: boolean; /** primeiro e último mês que a tela tem */ min?: Month; max?: Month }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(Number(month.slice(0, 4)))
  useEffect(() => { if (disabled) setOpen(false) }, [disabled]) // salvando: nada de trocar de mês pelo popover
  const pick = (m: Month) => { setOpen(false); if (m !== month) onChange(m) }
  const now = thisMonth()

  const icon = 'size-7 text-muted-foreground'

  return (
    <div className="inline-flex items-center gap-0.5">
      <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" disabled={disabled || month <= min} onClick={() => onChange(addMonths(month, -1))}><ChevronLeft aria-hidden /></Button>
      <Popover open={open} onOpenChange={o => { if (o) setYear(Number(month.slice(0, 4))); setOpen(o) }}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="px-1.5 text-sm font-semibold text-foreground sm:min-w-34" aria-label={label(month)} aria-haspopup="dialog" disabled={disabled}>
            <span className="max-sm:hidden">{label(month)}</span><span className="sm:hidden" aria-hidden>{SHORT[Number(month.slice(5, 7)) - 1].replace(/^./, c => c.toUpperCase())} {month.slice(0, 4)}</span><ChevronDown className="size-3 text-muted-foreground" aria-hidden />
          </Button>
        </PopoverTrigger>
        {/* abriu: o foco vai para o mês escolhido; Esc fecha só o popover, não chega à tela */}
        <PopoverContent align="start" className="w-[min(232px,calc(100vw-32px))] p-2.5" aria-label="Escolher mês"
          onOpenAutoFocus={e => { const el = (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>('[aria-current="date"]'); if (el) { e.preventDefault(); el.focus() } }}
          onEscapeKeyDown={e => e.stopPropagation()}>
          <div className="mb-2 flex items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon-xs" className={icon} aria-label="Ano anterior" disabled={`${year - 1}-12` < min} onClick={() => setYear(y => y - 1)}><ChevronLeft aria-hidden /></Button>
            <b className="flex-1 text-center text-sm font-semibold text-foreground">{year}</b>
            <Button type="button" variant="ghost" size="icon-xs" className={icon} aria-label="Próximo ano" disabled={`${year + 1}-01` > max} onClick={() => setYear(y => y + 1)}><ChevronRight aria-hidden /></Button>
          </div>
          <ToggleGroup type="multiple" value={[month]} rovingFocus={false} spacing={1} className="grid w-full grid-cols-3 gap-1">
            {SHORT.map((n, i) => {
              const m = `${year}-${String(i + 1).padStart(2, '0')}`
              return <ToggleGroupItem key={m} value={m} disabled={m < min || m > max} aria-current={m === month ? 'date' : undefined} onClick={() => pick(m)}
                className={cn('h-8.5 px-0 text-xs font-normal capitalize hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  m === now && 'ring-1 ring-muted-foreground ring-inset', m === month && 'font-semibold data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90')}>{n}</ToggleGroupItem>
            })}
          </ToggleGroup>
          {now !== month && <div className="mt-2 border-t pt-2"><Button type="button" variant="link" size="xs" onClick={() => pick(now)}>Ir para este mês</Button></div>}
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon-sm" aria-label="Próximo mês" disabled={disabled || month >= max} onClick={() => onChange(addMonths(month, 1))}><ChevronRight aria-hidden /></Button>
    </div>
  )
}
