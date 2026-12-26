import { useEffect, useState } from 'react'
import { clearBinanceCredentials, hasBinanceCredentials, setBinanceCredentials } from '../../cripto/secrets'
import { useData } from '../../state/DataProvider'
import { errText } from '../../domain/text'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** Chave só de leitura da Binance, guardada no Vault do Supabase (do dono); o segredo só fica na tela enquanto é digitado. */
export function Binance() {
  const { api, owner, reload, binance, refreshQuotesNow, data } = useData()
  const [saved, setSaved] = useState<boolean | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [secret, setSecret] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [connecting, setConnecting] = useState(false) // instruções e campos só depois de "Conectar"
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // saldo guardado de quando havia chave: também dá para tirar
  const leftover = saved === false && data.cryptoBalances.some(c => c.qty > 0)

  useEffect(() => { hasBinanceCredentials(owner).then(setSaved, () => setSaved(false)) }, [owner])

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn(); setError(null) } catch (e) { setError(`${what}: ${errText(e)}`) }
    setBusy(false)
  }
  const save = () => run('Não foi possível salvar', async () => {
    await setBinanceCredentials(owner, apiKey, secret)
    setApiKey(''); setSecret(''); setSaved(true); setConnecting(false)
    await binance.syncNow(); await refreshQuotesNow()
  })
  // os saldos zeram (somem do patrimônio), mas o aportado digitado fica guardado para quando a chave voltar
  const remove = () => run('Não foi possível remover', async () => {
    await clearBinanceCredentials(owner); await api.rendaFixaRepo.saveCryptoBalances([], new Date().toISOString()); await reload()
    binance.reset()
    setSaved(false); setConfirm(false)
  })

  return (
    <Card className="gap-3 p-4">
      <h2 className="text-sm font-semibold text-foreground">Cripto <span className="font-normal text-muted-foreground">· saldos, só leitura</span></h2>
      <div className="flex items-center gap-3 rounded-md border px-3 py-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-xs font-bold text-foreground" aria-hidden>B</span>
        <div className="min-w-0 flex-1">
          <b className="text-sm text-foreground">Binance</b>
          <div className={cn('text-xs', saved && binance.error ? 'text-destructive' : 'text-muted-foreground')}>{saved === null ? '…' : saved ? binance.error ?? 'Chave salva no cofre' : leftover ? 'Não conectada · o último saldo lido ainda conta no patrimônio' : 'Não conectada'}</div>
        </div>
        {saved && (binance.error
          ? <Badge variant="outline" className="border-destructive/40 text-destructive">erro</Badge>
          : <Badge variant="outline" className="border-primary/40 text-primary">ok</Badge>)}
        {(saved || leftover) && !confirm && <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>{saved ? 'Remover chave' : 'Remover saldos'}</Button>}
        {saved === false && !connecting && <Button size="sm" variant="outline" onClick={() => setConnecting(true)}>Conectar</Button>}
      </div>
      <AlertDialog open={confirm} onOpenChange={o => { if (!o && !busy) setConfirm(false) }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {leftover ? 'os saldos' : 'a chave'} da Binance?</AlertDialogTitle>
            <AlertDialogDescription>Os saldos saem do patrimônio. Para voltar, é só conectar de novo.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
          <AlertDialogFooter>
            <AlertDialogCancel size="sm" disabled={busy}>Cancelar</AlertDialogCancel>
            {/* botão comum: o diálogo fica aberto até a remoção terminar */}
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>Remover</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {saved === false && connecting && <>
        <ol className="list-decimal space-y-1 pl-4.5 text-xs text-muted-foreground">
          <li>No site da Binance, abra <b className="text-foreground">Gerenciamento de API</b> e crie uma chave do tipo gerada pelo sistema.</li>
          <li>Deixe ligado <b className="text-foreground">só “Enable Reading”</b>. Nada de trade, saque ou transferência. <b className="text-foreground">Não restrinja por IP</b>: a leitura sai dos servidores do yield (Supabase), não do seu aparelho.</li>
          <li>Cole a API Key e a Secret Key aqui. Elas ficam cifradas no cofre do servidor (Vault do Supabase) e a Secret Key nunca volta ao navegador; o yield só lê saldos e recusa qualquer outra chamada.</li>
        </ol>
        <div className="grid max-w-md gap-2">
          <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">API Key<Input autoComplete="off" autoFocus value={apiKey} onChange={e => setApiKey(e.target.value)} /></Label>
          <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">Secret Key<Input type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} /></Label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setConnecting(false); setApiKey(''); setSecret('') }}>Cancelar</Button>
            <Button size="sm" disabled={busy} onClick={() => void save()}>Salvar e ler saldos</Button>
          </div>
        </div>
      </>}
      {error && !confirm && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
    </Card>
  )
}
