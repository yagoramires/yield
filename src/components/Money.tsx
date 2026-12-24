import { formatBRL } from '@/domain/money'
import type { Cents } from '@/domain/types'
import { cn } from '@/lib/utils'

const TONE = { pos: 'text-pos', destructive: 'text-destructive', sav: 'text-sav' } as const

/** Valor em reais a partir de centavos (respeita o modo olhinho). Sinal e cor só no plano do mês; KPIs ficam neutros. */
export function Money({ cents, sign, tone, className }: {
  /** valor em centavos; com `sign` vale o módulo */
  cents: Cents
  /** prefixo explícito: '+' (entrada) ou '−' (saída, guardado) */
  sign?: '+' | '−'
  /** cor: pos (verde), destructive (vermelho), sav (amarelo); sem tom herda a cor do texto */
  tone?: keyof typeof TONE
  /** classes extras (tamanho, peso) */
  className?: string
}) {
  return (
    <span className={cn('font-mono tabular-nums whitespace-nowrap', tone && TONE[tone], className)}>
      {sign}{formatBRL(sign ? Math.abs(cents) : cents)}
    </span>
  )
}
