import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

/** Envolve os skeletons de um trecho; o leitor de tela ouve `label` no lugar deles. */
export function Carregando({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="status" className={className}><span className="sr-only">{label}</span>{children}</div>
}

/** Linhas de lista carregando: ícone, título, detalhe e valor. */
export function CarregandoLinhas({ label, n = 3 }: { label: string; n?: number }) {
  return (
    <Carregando label={label} className="flex flex-col">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5 py-2.5">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
          <Skeleton className="h-4 w-20 shrink-0" />
        </div>
      ))}
    </Carregando>
  )
}
