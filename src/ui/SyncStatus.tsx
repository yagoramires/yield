import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useData } from '../state/DataProvider'

/** "agora", "há 5 min", "há 3 h", "ontem", "12/10": quando foi a última vez. */
export function ago(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return 'nunca'
  const min = Math.floor((nowMs - Date.parse(iso)) / 60_000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.floor(min / 60)} h`
  if (min < 48 * 60) return 'ontem'
  const d = new Date(iso) // gravado em UTC; a data mostrada é a local
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** "30/10 às 14:05" no horário local a partir de um ISO em UTC. */
export function localStamp(iso: string): string {
  const d = new Date(iso), p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} às ${p(d.getHours())}:${p(d.getMinutes())}`
}
/** A linha que fica no menu: a fonte mais desatualizada manda (fonte nunca lida não conta); erro e sincronizando vêm antes. */
export function syncSummary(rows: { at: string | null; error?: string }[], busy: boolean, nowMs = Date.now()): string {
  if (busy) return 'Sincronizando…'
  if (rows.some(r => r.error)) return 'Erro ao sincronizar'
  const oldest = rows.map(r => r.at).filter((x): x is string => !!x).sort()[0]
  return oldest ? `Sincronizado ${ago(oldest, nowMs)}` : 'Ainda não sincronizado'
}

const latest = (xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null

/** Quando cada fonte foi lida pela última vez, o erro se houver, e um botão que sincroniza tudo. Fica no menu, em todas as telas. */
export function SyncStatus({ mini = false }: { mini?: boolean }) {
  const { data, gastos, binance, lastRefresh, refreshing, refreshQuotesNow } = useData()
  const [open, setOpen] = useState(false)
  const g = gastos.data
  const hasPluggy = g.pluggyItems.length > 0
  // sem chave só aparece enquanto ainda há saldo guardado
  const hasBinance = !!binance.error || (binance.noKey ? data.cryptoBalances.some(c => c.qty > 0) : data.cryptoBalances.length > 0)
  const busy = gastos.syncing || binance.syncing || refreshing
  const pluggyErr = gastos.lastSyncResult?.errors[0]
  const pluggyAt = latest(g.accounts.filter(a => a.source === 'pluggy').map(a => a.lastSyncAt))
  const binanceAt = binance.noKey ? null : latest(data.cryptoBalances.map(c => c.fetchedAt))
  // a última cotação gravada vale também logo depois de abrir o app, antes da primeira atualização
  const quotesAt = lastRefresh?.at ?? latest(data.quotes.filter(q => q.source !== 'manual').map(q => q.fetchedAt))
  const rows: { label: string; text: string; at: string | null; error?: string }[] = [
    ...(hasPluggy ? [{ label: 'Open Finance', at: pluggyAt, text: gastos.syncing ? 'sincronizando…' : ago(pluggyAt), error: pluggyErr && `${pluggyErr.label}: ${pluggyErr.message}` }] : []),
    ...(hasBinance ? [{ label: 'Binance', at: binanceAt, text: binance.syncing ? 'lendo…' : binance.noKey ? 'não conectada' : ago(binanceAt), error: binance.error ?? undefined }] : []),
    { label: 'Cotações', at: quotesAt, text: refreshing ? 'atualizando…' : ago(quotesAt) },
  ]
  const syncAll = () => {
    if (hasPluggy) void gastos.syncNow()
    void (hasBinance ? binance.syncNow().then(refreshQuotesNow) : refreshQuotesNow())
  }
  const err = rows.find(r => r.error)
  const dot = (bad: boolean, off = false) => <span className={cn('size-1.5 shrink-0 rounded-full', bad ? 'bg-destructive' : off ? 'bg-muted-foreground/40' : 'bg-primary')} aria-hidden />
  const spin = busy ? 'animate-spin' : undefined
  // menu recolhido: só o botão, com o resumo no título e uma bolinha vermelha se alguma fonte falhou
  if (mini) return (
    <div data-tour="sync" className="flex justify-center border-t border-sidebar-border pt-2">
      <Button variant="ghost" size="icon-sm" className="relative" aria-label={busy ? 'Sincronizando' : 'Sincronizar tudo'} disabled={busy} onClick={syncAll}
        title={rows.map(r => `${r.label}: ${r.error ? `erro (${r.error})` : r.text}`).join('\n')}>
        <RefreshCw aria-hidden className={spin} />{err && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-destructive" aria-hidden />}
      </Button>
    </div>
  )
  // uma linha no menu; o detalhe de cada fonte abre num popover para cima
  return (
    <div data-tour="sync" className="flex items-center gap-1 border-t border-sidebar-border pt-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="h-8 min-w-0 flex-1 shrink justify-start gap-2 px-1.5 text-xs font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[state=open]:bg-sidebar-accent dark:hover:bg-sidebar-accent">
            {dot(!!err)}<span className="truncate">{syncSummary(rows, busy)}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" className="flex w-60 flex-col gap-1.5 p-3" aria-label="Sincronização"
          onEscapeKeyDown={e => e.stopPropagation()}>
          {rows.map(r => (
            <div key={r.label} className="flex items-center gap-1.5 text-xs text-muted-foreground" title={r.error}>
              {dot(!!r.error, !r.at)}{r.label}<span className="ml-auto text-muted-foreground/70">{r.error ? 'erro' : r.text}</span>
            </div>
          ))}
          {err && <div className="text-2xs leading-snug break-words text-destructive">{err.error}</div>}
          <Button variant="ghost" size="sm" className="mt-1 w-full" disabled={busy} onClick={syncAll}><RefreshCw aria-hidden className={spin} />{busy ? 'Sincronizando…' : 'Sincronizar tudo'}</Button>
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon-sm" aria-label="Sincronizar tudo" title="Sincronizar tudo" disabled={busy} onClick={syncAll}><RefreshCw aria-hidden className={spin} /></Button>
    </div>
  )
}
