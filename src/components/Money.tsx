import { formatBRL, formatCents } from '@/domain/money'
import type { Cents } from '@/domain/types'
import { cn } from '@/lib/utils'

const TONE = { pos: 'text-pos', destructive: 'text-destructive', sav: 'text-sav' } as const

/** Valor em reais a partir de centavos (respeita o modo olhinho). Cor no valor só para ganho e perda. */
export function Money({ cents, sign, tone, plain, className }: {
  /** valor em centavos; com `sign` vale o módulo */
  cents: Cents
  /** prefixo explícito: '+' (entrada) ou '−' (saída, guardado) */
  sign?: '+' | '−'
  /** cor: pos (verde), destructive (vermelho), sav (amarelo); sem tom herda a cor do texto */
  tone?: keyof typeof TONE
  /** só o número, sem o "R$": listas e tabelas em que tudo é dinheiro */
  plain?: boolean
  /** classes extras (tamanho, peso) */
  className?: string
}) {
  const v = sign ? Math.abs(cents) : cents
  // "-R$ 1.234,56" → sinal, cifrão (mais leve, classe cifra) e número
  const [menos, numero] = formatBRL(v).split('R$')
  return (
    <span className={cn('font-mono tabular-nums whitespace-nowrap', tone && TONE[tone], className)}>
      {plain ? <>{sign}{formatCents(v)}</> : <>{sign}{menos && '−'}<span className="cifra">R$</span>{numero}</>}
    </span>
  )
}
