import { Money } from '@/components/Money'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { remaining, type Purchase } from '../../domain/parcelas'
import { plural } from '../../domain/text'
import type { ISODate } from '../../domain/types'

/** "Quitar tudo" no grupo Parcelas: tira do plano o que falta das compras no cartão, sem esperar o banco. */
export function QuitarParcelas({ open, nameOf, today, busy, onConfirm }: { open: Purchase[]; nameOf(p: Purchase): string; today: ISODate; busy: boolean; onConfirm(): void }) {
  const rows = open.map(p => ({ p, falta: remaining(p, today) })).sort((a, b) => b.falta.cents - a.falta.cents)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button size="xs" variant="outline" disabled={busy}>Quitar tudo</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Quitou {rows.length === 1 ? 'esta compra' : `estas ${rows.length} compras`}?</AlertDialogTitle>
          <AlertDialogDescription>As parcelas que faltam saem do plano deste mês em diante, sem esperar o banco. As que já foram cobradas ficam. Dá pra desfazer depois.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="max-h-64 overflow-y-auto rounded-md border px-3 text-sm">
          {rows.map(({ p, falta }) => (
            <div key={p.members[0].txnId} className="flex items-baseline gap-3 border-b py-2 last:border-b-0">
              <span className="min-w-0 flex-1 truncate">{nameOf(p)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{falta.count === 1 ? 'falta 1' : `faltam ${falta.count}`} de {p.total}</span>
              <Money cents={falta.cents} />
            </div>
          ))}
        </div>
        <div className="flex items-baseline justify-between text-sm font-medium"><span>{plural(rows.length, 'compra', 'compras')}</span><Money cents={rows.reduce((s, r) => s + r.falta.cents, 0)} /></div>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={onConfirm}>Quitar tudo</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
