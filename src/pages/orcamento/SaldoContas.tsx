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
      <DialogTrigger asChild><Button variant="secondary" size="sm" className="shrink-0">Ver bancos</Button></DialogTrigger>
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

/** Rodapé das contas do bloco: quantas contas, quando foram lidas e o botão que abre os bancos. `mostrarSaldo`: quando o total não está nas linhas de cima. */
export function SaldoContas({ data, mostrarSaldo, onGerenciar }: { data: GastosData; mostrarSaldo: boolean; onGerenciar(): void }) {
  const { contas, withBal, cartoes, totalCents, faturaCents } = liveAccounts(data)
  const at = withBal.map(a => a.balanceAt).filter(Boolean).sort().at(-1)
  const tem = contas.length + cartoes.length > 0
  return (
    <div className="mt-4 flex items-center justify-between gap-4 text-xs text-muted-foreground">
      <span className="min-w-0">
        {!withBal.length && !cartoes.length ? 'Conecte um banco para ver o saldo aqui.' : <>
          {mostrarSaldo && <>Nas contas hoje <Money cents={totalCents} />{cartoes.length > 0 && <>, fatura aberta <Money cents={faturaCents} /></>}<br /></>}
          {plural(withBal.length, 'conta', 'contas')}{at && `, ${withBal.length === 1 ? 'lida' : 'lidas'} em ${localStamp(at)}`}
        </>}
      </span>
      {tem ? <Bancos contas={[...contas, ...cartoes]} onGerenciar={onGerenciar} /> : <Button variant="secondary" size="sm" onClick={onGerenciar}>Conectar banco</Button>}
    </div>
  )
}
