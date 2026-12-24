import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteAccount, deletePluggyItem, saveCompanyNames, saveOwnerNames, savePluggyItem } from '../../db/gastosRepo'
import type { Account } from '../../domain/records'
import { validCompanyNames, validOwnerNames } from '../../domain/transferencias'
import { createPluggyClient, PluggyError } from '../../openfinance/pluggy'
import { clearPluggyCredentials, getPluggyAuth, setPluggyCredentials } from '../../openfinance/secrets'
import { vaultStatus } from '../../secrets/vault'
import { useData } from '../../state/DataProvider'
import { bankLine, investmentLine, parseItemId } from './build'
import { ago } from '../../ui/SyncStatus'
import { initial } from '../../profiles/profiles'
import { PluggyGuia } from './PluggyGuia'
import { errText, plural } from '../../domain/text'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

type Status = { ok: boolean; text: string }

const ERR = 'rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
const WARN = 'rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2.5 text-sm text-s-duvida'
const INFO = 'rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground'
const OK = 'border-primary/40 text-primary'

export function OpenFinance() {
  const { db, reload, gastos: { data, syncNow, syncing, lastSyncResult } } = useData()
  const [saved, setSaved] = useState<boolean | null>(null) // só presença: o secret nunca entra no estado
  const [editing, setEditing] = useState(false)
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [confirm, setConfirm] = useState<'apagar-creds' | { itemId: string; label: string } | null>(null)
  const [name, setName] = useState('')
  const [itemText, setItemText] = useState('')
  const [tests, setTests] = useState<Record<string, Status> | null>(null)
  const [testing, setTesting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guide, setGuide] = useState(false)
  const [showCreds, setShowCreds] = useState(false) // credenciais salvas ficam atrás de um link: quase nunca mudam

  useEffect(() => {
    vaultStatus().then(s => setSaved(s.pluggy), () => setSaved(false))
  }, [])

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn(); setError(null) } catch (e) { setError(`${what}: ${errText(e)}`) }
    setBusy(false)
  }

  const saveCreds = () => run('Não foi possível salvar', async () => {
    await setPluggyCredentials(clientId, clientSecret)
    setClientId(''); setClientSecret(''); setEditing(false); setSaved(true)
  })
  const clearCreds = () => run('Não foi possível apagar', async () => {
    await clearPluggyCredentials()
    setSaved(false); setConfirm(null)
  })
  const addItem = () => run('Não foi possível adicionar', async () => {
    const label = name.trim()
    if (!label) throw new Error('Dê um nome para o banco')
    await savePluggyItem(db, parseItemId(itemText), label)
    await reload()
    setName(''); setItemText('')
  })
  const removeItem = (itemId: string) => run('Não foi possível tirar', async () => {
    await deletePluggyItem(db, itemId)
    await reload()
    setConfirm(null)
  })

  const test = async () => {
    setTesting(true); setError(null)
    const auth = await getPluggyAuth().catch(() => null)
    if (!auth) { setError('Salve o Client ID e o Client Secret primeiro'); setTesting(false); return }
    const client = createPluggyClient(auth, tauriFetch as typeof fetch)
    const out: Record<string, Status> = {}
    for (const it of data.pluggyItems) {
      try { out[it.itemId] = { ok: true, text: plural((await client.listAccounts(it.itemId)).length, 'conta', 'contas') } }
      catch (e) { out[it.itemId] = { ok: false, text: e instanceof PluggyError ? e.message : errText(e) } }
    }
    setTests(out); setTesting(false)
  }

  const status = (itemId: string): Status | null => {
    if (tests?.[itemId]) return tests[itemId]
    const err = lastSyncResult?.errors.find(e => e.itemId === itemId)
    return err ? { ok: false, text: err.message } : null
  }

  const generalErrors = lastSyncResult?.errors.filter(e => !e.itemId) ?? []
  const credsForm = saved === false || editing
  const confirmItem = typeof confirm === 'object' && confirm ? confirm : null

  const credentials = saved === null ? null : credsForm ? (
    <div className="grid max-w-md gap-2">
      <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">Client ID<Input className="h-8" autoComplete="off" value={clientId} onChange={e => setClientId(e.target.value)} /></Label>
      <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">Client Secret<Input className="h-8" type="password" autoComplete="off" value={clientSecret} onChange={e => setClientSecret(e.target.value)} /></Label>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => void saveCreds()}>Salvar no cofre</Button>
        {editing && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(false); setClientId(''); setClientSecret('') }}>Cancelar</Button>}
      </div>
      {guide && error && <div role="alert" className={ERR}>{error}</div>}
    </div>
  ) : (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Client ID e Client Secret salvos no cofre do sistema</span>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(true)}>Trocar</Button>
        <Button size="sm" variant="ghost" disabled={busy} className="text-destructive hover:text-destructive" onClick={() => setConfirm('apagar-creds')}>Apagar</Button>
      </div>
      {confirm === 'apagar-creds' && (
        <div className={cn('mt-2', WARN)}>
          Apagar o Client ID e o Client Secret do cofre? Sem eles o Yield não consegue sincronizar.
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void clearCreds()}>Apagar</Button>
          </div>
        </div>
      )}
    </>
  )

  const banks = data.pluggyItems.length > 0 && (
    <div className="grid gap-2">
      {data.pluggyItems.map(it => {
        const l = bankLine(data.accounts, it.itemId, status(it.itemId), ago)
        // da última leitura: quando a Pluggy atualizou o banco e o que a conexão pede (login de novo, autorização vencendo)
        const h = lastSyncResult?.items?.find(x => x.itemId === it.itemId)
        return (
          <div key={it.itemId} className="flex items-center gap-3 rounded-md border px-3 py-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-xs font-bold text-foreground" aria-hidden>{initial(it.label)}</span>
            <div className="min-w-0 flex-1"><b className="text-sm text-foreground">{it.label}</b><div className={cn('text-xs', l.state === 'erro' ? 'text-destructive' : 'text-muted-foreground')}>{l.text}{l.state !== 'erro' && h?.updatedAt ? ` · banco atualizado na Pluggy ${ago(h.updatedAt)}` : ''}</div>
              {h?.problem && l.state !== 'erro' && <div className="text-2xs text-s-duvida">{h.problem}</div>}</div>
            {l.state === 'erro'
              ? <Button size="sm" variant="outline" onClick={() => setGuide(true)} title="Abra o Meu Pluggy e entre de novo no banco">Reconectar</Button>
              : l.state === 'ok' && <Badge variant="outline" className={OK}>ok</Badge>}
            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Tirar ${it.label}`} onClick={() => setConfirm(it)}>tirar</Button>
          </div>
        )
      })}
    </div>
  )

  const addBank = (
    <>
      <div className="flex flex-wrap gap-2">
        <Input className="h-8 w-32" placeholder="nome do banco" aria-label="Nome do banco" value={name} onChange={e => setName(e.target.value)} />
        <Input className="h-8 min-w-[200px] flex-1" placeholder="cole o itemId" aria-label="itemId" value={itemText} onChange={e => setItemText(e.target.value)} />
        <Button size="sm" disabled={busy} onClick={() => void addItem()}>Adicionar</Button>
      </div>
      {error && <div role="alert" className={cn('mt-2', ERR)}>{error}</div>}
      {data.pluggyItems.length > 0 && <div className="mt-2">{banks}</div>}
      {data.pluggyItems.length > 0 && (
        <Button size="sm" variant="outline" className="mt-2" disabled={testing || busy} onClick={() => void test()}>{testing ? 'Testando…' : 'Testar conexão'}</Button>
      )}
    </>
  )

  const configured = saved === true || data.pluggyItems.length > 0
  const done = [false, false, false, false, saved === true, data.pluggyItems.length > 0]

  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Open Finance (Pluggy + Meu Pluggy)</h2>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className={OK}>{plural(data.pluggyItems.length, 'banco conectado', 'bancos conectados')}</Badge>
          {configured && <Button size="sm" variant="outline" onClick={() => setGuide(true)}>Passo a passo</Button>}
        </div>
      </div>
      <div className={INFO}><b className="text-foreground">O Yield só lê seus dados: não move dinheiro nem inicia pagamentos.</b> Ele lista contas, transações e investimentos, e só pede à Pluggy que releia o banco quando você escolhe "Pedir releitura aos bancos".</div>
      {!configured ? (
        <div>
          <p className="mb-2 text-sm text-muted-foreground">Traga contas e cartões automaticamente, de graça, pelo Meu Pluggy. Leva uns 15 minutos, uma vez só.</p>
          <Button size="sm" onClick={() => setGuide(true)}>Conectar bancos</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {banks || <p className="text-xs text-muted-foreground">Nenhum banco ainda: use + Adicionar banco.</p>}
          {confirmItem && (
            <div className={WARN}>
              Tirar {confirmItem.label}? As contas e os lançamentos já baixados continuam no Yield; só deixa de sincronizar.
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</Button>
                <Button size="sm" variant="destructive" disabled={busy} onClick={() => void removeItem(confirmItem.itemId)}>Tirar</Button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setGuide(true)}>+ Adicionar banco</Button>
            <Button size="sm" variant="outline" disabled={testing || busy} onClick={() => void test()}>{testing ? 'Testando…' : 'Testar conexão'}</Button>
            <Button size="sm" disabled={syncing} onClick={() => void syncNow()}>{syncing ? 'Sincronizando…' : '↻ Sincronizar agora'}</Button>
            <Button size="sm" variant="outline" disabled={syncing} onClick={() => void syncNow(true)} title="Pede à Pluggy que releia os bancos antes de sincronizar (a Pluggy limita a 1 vez por hora; pode levar até 90 s)">Pedir releitura aos bancos</Button>
          </div>
          {saved === false && <div className="mt-1">{credentials}</div>}
          {!guide && error && <div role="alert" className={ERR}>{error}</div>}
          {generalErrors.map(e => <div key={e.message} role="alert" className={ERR}>{e.message}</div>)}
          {lastSyncResult && !syncing && lastSyncResult.errors.length === 0 && (
            <div className={INFO}>Sincronizado: {plural(lastSyncResult.accounts, 'conta', 'contas')}, {plural(lastSyncResult.inserted, 'lançamento novo', 'lançamentos novos')}.</div>
          )}
          {lastSyncResult && !syncing && lastSyncResult.investments.map(c => <p key={c.itemId} className="text-xs text-muted-foreground">{investmentLine(c)}</p>)}
          <p className="text-xs text-muted-foreground">Sincroniza sozinho ao abrir o Yield (se passaram mais de 6 h). Os bancos atualizam no Meu Pluggy uma vez por dia.</p>
          <p className="text-xs text-muted-foreground">As compras e vendas de ações, FIIs, ETFs e BDRs da corretora também vêm da Pluggy, com as taxas. A importação da B3 continua valendo: a mesma operação não entra duas vezes, e a nota em PDF, quando chega, fica no lugar.</p>
          {saved && <>
            <Collapsible open={showCreds} onOpenChange={setShowCreds} className="contents">
            <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost"
              className="h-auto w-fit justify-start gap-1.5 rounded-sm border-t px-0 pt-2 pb-0 text-left font-normal whitespace-normal text-foreground has-[>svg]:px-0 hover:bg-transparent dark:hover:bg-transparent">
              <ChevronRight aria-hidden className={cn('size-3.5 transition-transform', showCreds && 'rotate-90')} />
              Avançado <span className="text-xs text-muted-foreground">credenciais da Pluggy · só se você usa a sua própria conta</span>
            </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="sm:pl-5">{credentials}</CollapsibleContent>
            </Collapsible>
          </>}
        </div>
      )}
      {guide && (
        <PluggyGuia start={saved ? 5 : 0} done={done} credentials={credentials} addBank={addBank} onClose={() => { setGuide(false); setError(null) }} />
      )}
    </Card>
  )
}

export function Contas() {
  const { db, reload, gastos: { data } } = useData()
  const [del, setDel] = useState<Account | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [names, setNames] = useState(data.ownerNames.join(', '))
  const [namesMsg, setNamesMsg] = useState<string | null>(null)
  const [companies, setCompanies] = useState(data.companyNames.join(', '))
  const [companiesMsg, setCompaniesMsg] = useState<string | null>(null)
  const count = (id: string) => data.txns.filter(t => t.accountId === id).length

  const salvarNomes = async () => {
    const v = validOwnerNames(names)
    if ('error' in v) return setNamesMsg(v.error)
    setBusy(true)
    try { await saveOwnerNames(db, v.names); await reload(); setNames(v.names.join(', ')); setNamesMsg('Salvo.') }
    catch (e) { setNamesMsg(`Não foi possível salvar: ${errText(e)}`) }
    setBusy(false)
  }

  const salvarEmpresas = async () => {
    const v = validCompanyNames(companies)
    if ('error' in v) return setCompaniesMsg(v.error)
    setBusy(true)
    try { await saveCompanyNames(db, v.names); await reload(); setCompanies(v.names.join(', ')); setCompaniesMsg('Salvo.') }
    catch (e) { setCompaniesMsg(`Não foi possível salvar: ${errText(e)}`) }
    setBusy(false)
  }

  const apagar = async (a: Account) => {
    setBusy(true)
    try { await deleteAccount(db, a.id); await reload(); setDel(null); setError(null) }
    catch (e) { setError(`Não foi possível apagar a conta: ${errText(e)}`) }
    setBusy(false)
  }

  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Contas</h2>
        <p className="mt-1 text-xs text-muted-foreground">Contas e cartões trazidos da Pluggy ou de extratos. Apague uma conta repetida para o saldo não contar em dobro.</p>
      </div>
      {data.accounts.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma conta ainda.</p> : (
        <div className="overflow-hidden rounded-md border" role="region" aria-label="Tabela com rolagem horizontal" tabIndex={0}>
          <Table className="min-w-[520px] text-sm">
            <TableHeader><TableRow><TableHead>Instituição</TableHead><TableHead>Conta</TableHead><TableHead>Origem</TableHead><TableHead className="text-right">Lançamentos</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.accounts.map(a => (
                <TableRow key={a.id}>
                  <TableCell>{a.institution}</TableCell>
                  <TableCell>{a.name}{a.number ? <span className="text-muted-foreground"> ···{a.number.replace(/\D/g, '').slice(-4)}</span> : null}</TableCell>
                  <TableCell className="text-muted-foreground">{a.source === 'pluggy' ? 'Pluggy' : 'extrato'}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">{count(a.id)}</TableCell>
                  <TableCell className="text-right"><Button size="xs" variant="ghost" disabled={busy} onClick={() => setDel(a)}>apagar</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {del && (
        <div className={WARN}>
          Apagar a conta {del.name}? Os {count(del.id)} lançamentos dela também serão apagados.
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setDel(null)}>Cancelar</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void apagar(del)}>Apagar</Button>
          </div>
        </div>
      )}
      {error && <div role="alert" className={ERR}>{error}</div>}
      <div className="mt-1 flex flex-col gap-2 border-t pt-3.5">
        <h3 className="text-sm font-semibold text-foreground">Transferências entre suas contas</h3>
        <p className="text-xs text-muted-foreground">
          Saída numa conta e entrada do mesmo valor noutra, até 3 dias depois, viram Transferência sozinhas e não contam como gasto nem como entrada.
          Para contas fora do app, diga como seu nome aparece nos extratos: Pix e TED com ele também viram Transferência. Se você tem empresa (PJ ou MEI), informe o nome ou o CNPJ dela: o que ela paga conta como Receita.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input className="h-8 min-w-[220px] flex-1" placeholder="Seu nome nos extratos (variações separadas por vírgula)" aria-label="Seu nome nos extratos" value={names} onChange={e => { setNames(e.target.value); setNamesMsg(null) }} />
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void salvarNomes()}>Salvar</Button>
        </div>
        {namesMsg && <div className={namesMsg === 'Salvo.' ? 'text-xs text-muted-foreground' : ERR}>{namesMsg}</div>}
        <div className="flex flex-wrap gap-2">
          <Input className="h-8 min-w-[220px] flex-1" placeholder="Nome ou CNPJ da sua empresa (separados por vírgula)" aria-label="Nome ou CNPJ da sua empresa" value={companies} onChange={e => { setCompanies(e.target.value); setCompaniesMsg(null) }} />
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void salvarEmpresas()}>Salvar</Button>
        </div>
        {companiesMsg && <div className={companiesMsg === 'Salvo.' ? 'text-xs text-muted-foreground' : ERR}>{companiesMsg}</div>}
      </div>
    </Card>
  )
}
