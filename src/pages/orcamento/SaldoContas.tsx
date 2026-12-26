import { Landmark } from 'lucide-react'
import type { GastosData } from '../../db/gastosRepo'
import type { Account } from '../../domain/records'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { localStamp } from '../../ui/SyncStatus'
import { plural } from '../../domain/text'

// saldo como a Pluggy informou na última sincronização; conta importada por arquivo não tem saldo
// só contas de bancos ainda conectados: as de um banco removido ficam no banco de dados com o saldo antigo
export function liveAccounts(data: GastosData) {
  const live = data.accounts.filter(a => a.source !== 'pluggy' || data.pluggyItems.some(i => i.itemId === a.itemId))
  const contas = live.filter(a => a.kind === 'conta'), cartoes = live.filter(a => a.kind === 'cartao' && a.balanceCents != null)
  const withBal = contas.filter(a => a.balanceCents != null)
  const soma = (as: Account[]) => as.reduce((s, a) => s + (a.balanceCents ?? 0), 0)
  return { contas, cartoes, withBal, totalCents: soma(withBal), faturaCents: soma(cartoes) }
}

/** Lista de bancos com o saldo de cada conta e a fatura de cada cartão; adicionar e remover banco fica nas Configurações. */
function Bancos({ contas, onGerenciar }: { contas: Account[]; onGerenciar(): void }) {
  const bancos = [...new Set(contas.map(a => a.institution))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" size="sm">Ver bancos</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Seus bancos</DialogTitle>
          <DialogDescription>Saldo das contas e fatura aberta dos cartões na última sincronização.</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-96 flex-col gap-4 overflow-y-auto">
          {bancos.map(banco => (
            <section key={banco} aria-label={banco}>
              <h3 className="text-sm font-semibold">{banco}</h3>
              {contas.filter(a => a.institution === banco).map(a => (
                <div key={a.id} className="flex items-baseline justify-between gap-3 py-1 text-sm">
                  <span className="min-w-0 truncate text-muted-foreground">{a.name}{a.kind === 'cartao' && ' · fatura'}</span>
                  {a.balanceCents == null ? <span className="shrink-0 text-xs text-muted-foreground">sem saldo</span> : <Money cents={a.balanceCents} sign={a.kind === 'cartao' && a.balanceCents ? (a.balanceCents > 0 ? '−' : '+') : undefined} />}
                </div>
              ))}
            </section>
          ))}
        </div>
        <DialogFooter><Button variant="outline" size="sm" onClick={onGerenciar}>Gerenciar bancos</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Card "Nas contas hoje": o saldo das contas e a fatura em aberto dos cartões. */
export function SaldoContas({ data, onGerenciar }: { data: GastosData; onGerenciar(): void }) {
  const { contas, withBal, cartoes, totalCents, faturaCents } = liveAccounts(data)
  const at = withBal.map(a => a.balanceAt).filter(Boolean).sort().at(-1)
  return (
    <div className="flex h-full min-w-0 flex-col rounded-lg border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Landmark className="size-3.5" />Nas contas hoje</div>
      {withBal.length || cartoes.length ? <>
        <div className="mt-1 truncate text-2xl leading-tight font-semibold tracking-tight"><Money cents={totalCents} /></div>
        <div className="truncate text-xs text-muted-foreground">
          {plural(withBal.length, 'conta', 'contas')}{cartoes.length > 0 && <> · fatura aberta <Money cents={faturaCents} /></>}{at && ` · ${localStamp(at)}`}
        </div>
      </> : <div className="mt-1 text-xs text-muted-foreground">Conecte um banco para ver o saldo aqui.</div>}
      <div className="mt-auto pt-3">{contas.length || cartoes.length ? <Bancos contas={[...contas, ...cartoes]} onGerenciar={onGerenciar} /> : <Button variant="outline" size="sm" onClick={onGerenciar}>Conectar banco</Button>}</div>
    </div>
  )
}
