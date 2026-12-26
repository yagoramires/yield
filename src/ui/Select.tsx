import { cn } from '@/lib/utils'
import { Select as UISelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export interface Option { value: string; label: string }

// o Radix não aceita item com value '': o "vazio" (ex.: "Todos os meses") vira um marcador só aqui dentro
const EMPTY = '__vazio__'
const enc = (v: string) => (v === '' ? EMPTY : v)
const dec = (v: string) => (v === EMPTY ? '' : v)

/** Lista suspensa no visual do app (shadcn Select). Mesma altura do Input e das abas (36px); `small` (32px) só em tabela e edição dentro da linha. */
export function Select({ value, onChange, options, ariaLabel, disabled, small }: {
  value: string; onChange(value: string): void; options: Option[]; ariaLabel?: string; disabled?: boolean; small?: boolean
}) {
  return (
    <UISelect value={enc(value)} onValueChange={v => { if (dec(v) !== value) onChange(dec(v)) }} disabled={disabled}>
      <SelectTrigger size={small ? 'sm' : 'default'} aria-label={ariaLabel} className={cn('max-w-full bg-secondary dark:bg-secondary', small ? 'px-2 text-xs' : 'min-w-30')}>
        <SelectValue placeholder="—" />
      </SelectTrigger>
      <SelectContent position="popper" aria-label={ariaLabel} className="max-h-72">
        {options.map(o => <SelectItem key={o.value} value={enc(o.value)}>{o.label}</SelectItem>)}
      </SelectContent>
    </UISelect>
  )
}
