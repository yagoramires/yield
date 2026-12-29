import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Ano do cabeçalho, com setas. Sem `onPrev`/`onNext` a seta fica desligada. */
export function AnoNav({ year, onPrev, onNext }: { year: string | number; onPrev?: () => void; onNext?: () => void }) {
  return (
    <div className="inline-flex items-center gap-0.5">
      <Button variant="ghost" size="icon-sm" aria-label="Ano anterior" disabled={!onPrev} onClick={onPrev}><ChevronLeft aria-hidden /></Button>
      <span className="px-1.5 text-sm font-semibold tabular-nums" aria-live="polite">{year}</span>
      <Button variant="ghost" size="icon-sm" aria-label="Próximo ano" disabled={!onNext} onClick={onNext}><ChevronRight aria-hidden /></Button>
    </div>
  )
}
