import { Landmark } from 'lucide-react'
import type { GastosData } from '../../db/gastosRepo'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { localStamp } from '../../ui/SyncStatus'
import { plural } from '../../domain/text'

// saldo como a Pluggy informou na última sincronização; conta importada por arquivo não tem saldo
// só contas de bancos ainda conectados: as de um banco removido ficam no banco de dados com o saldo antigo
export function liveAccounts(data: GastosData) {
  const live = data.accounts.filter(a => a.source !== 'pluggy' || data.pluggyItems.some(i => i.itemId === a.itemId))
  const contas = live.filter(a => a.kind === 'conta'), cartoes = live.filter(a => a.kind === 'cartao' && a.balanceCents != null)
  const withBal = contas.filter(a => a.balanceCents != null)
  return { contas, cartoes, withBal, totalCents: withBal.reduce((s, a) => s + (a.balanceCents ?? 0), 0) }
}

/** Card "Nas contas hoje": o saldo das contas e a fatura em aberto dos cartões. */
export function SaldoContas({ data, onOpenBancos }: { data: GastosData; onOpenBancos(): void }) {
  const { withBal, cartoes, totalCents } = liveAccounts(data)
  const at = withBal.map(a => a.balanceAt).filter(Boolean).sort().at(-1)
  const faturaCents = cartoes.reduce((s, a) => s + (a.balanceCents ?? 0), 0)
  return (
    <div className="flex h-full min-w-0 flex-col rounded-lg border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Landmark className="size-3.5" />Nas contas hoje</div>
      {withBal.length || cartoes.length ? <>
        <div className="mt-1 truncate text-2xl leading-tight font-semibold tracking-tight"><Money cents={totalCents} /></div>
        <div className="truncate text-xs text-muted-foreground">
          {plural(withBal.length, 'conta', 'contas')}{cartoes.length > 0 && <> · fatura aberta <Money cents={faturaCents} /></>}{at && ` · ${localStamp(at)}`}
        </div>
      </> : <div className="mt-1 text-xs text-muted-foreground">Conecte um banco para ver o saldo aqui.</div>}
      <div className="mt-auto pt-3"><Button variant="outline" size="sm" onClick={onOpenBancos}>Ver bancos</Button></div>
    </div>
  )
}
