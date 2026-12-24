import { Landmark, Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { saveBroker, saveIssuer } from '../../db/irRepo'
import type { Broker, Issuer } from '../../domain/records'
import { useData } from '../../state/DataProvider'
import { classColor } from '../resumoInvestimentos/build'
import { ico, TINT } from '../../ui/palette'
import { errText } from '../../domain/text'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

const NOTE = 'rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
const AV = 'inline-grid size-[30px] shrink-0 place-items-center rounded-full text-2xs font-bold tracking-tight text-(--ico) bg-[color-mix(in_srgb,var(--ico)_13%,transparent)] light:text-[color-mix(in_oklab,var(--ico)_58%,#000)] light:bg-[color-mix(in_srgb,var(--ico)_18%,transparent)]'

type Edit = { kind: 'issuer' | 'broker'; key: string; name: string; cnpj: string }

/** Empresas (por ticker) e corretoras (pelo nome das notas), com as pendências do ano primeiro. */
export function Cadastro({ issuers, brokers, tickers, brokerCodes, pending, onChanged }: {
  issuers: Map<string, Issuer>; brokers: Map<string, Broker>; tickers: { ticker: string; cls: string }[]; brokerCodes: string[]
  pending: { tickers: string[]; brokers: string[] }; onChanged(): Promise<void>
}) {
  const { db } = useData()
  const [edit, setEdit] = useState<Edit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (!edit) return
    setBusy(true)
    try {
      if (edit.kind === 'issuer') await saveIssuer(db, { ticker: edit.key, name: edit.name, cnpj: edit.cnpj })
      else await saveBroker(db, { code: edit.key, name: edit.name, cnpj: edit.cnpj })
      await onChanged(); setEdit(null); setError(null)
    } catch (e) { setError(errText(e)) }
    setBusy(false)
  }

  const order = (keys: string[], missing: string[]) => [...new Set([...missing, ...keys])]
  const form = (e: Edit) => (
    <div className="mt-1.5 flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
        <Input className="h-8" aria-label="Razão social" placeholder="Razão social" autoFocus value={e.name} onChange={x => setEdit({ ...e, name: x.target.value })} />
        <Input className="h-8" aria-label="CNPJ" placeholder="CNPJ" value={e.cnpj} onChange={x => setEdit({ ...e, cnpj: x.target.value })} onKeyDown={x => x.key === 'Enter' && void save()} />
      </div>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => { setEdit(null); setError(null) }}>Cancelar</Button><Button size="sm" disabled={busy} onClick={() => void save()}>Salvar</Button></div>
      {error && <div role="alert" className={NOTE}>{error}</div>}
    </div>
  )

  const row = (kind: Edit['kind'], key: string, current: Issuer | Broker | undefined, avatar: ReactNode, missing: boolean) => {
    const editing = edit?.kind === kind && edit.key === key
    return (
      <div key={key} className={cn('flex items-start gap-3 border-t px-4 py-2.5 first:border-t-0', editing && 'bg-accent/50')}>
        {avatar}
        <div className="flex min-w-0 flex-1 flex-col">
          {editing ? <><b className="text-sm text-foreground">{key}</b>{edit && form(edit)}</> : <>
            <div className="truncate text-sm font-semibold text-foreground">{current?.name ?? key}</div>
            <div className="truncate text-xs text-muted-foreground">{kind === 'issuer' || current ? <span>{key}</span> : null}{current ? <span> · {current.cnpj}</span> : <span className={missing ? 'text-s-duvida' : ''}>{kind === 'issuer' ? ' · ' : ''}sem CNPJ cadastrado</span>}</div>
          </>}
        </div>
        {!editing && (
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Editar ${key}`} onClick={() => { setEdit({ kind, key, name: current?.name ?? '', cnpj: current?.cnpj ?? '' }); setError(null) }}><Pencil aria-hidden /></Button>
        )}
      </div>
    )
  }

  const cls = new Map(tickers.map(t => [t.ticker, t.cls]))
  const head = (title: string, extra?: string) => <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground"><span>{title}</span>{extra && <span>{extra}</span>}</div>
  return (
    <div className="flex flex-col gap-3">
      {error && !edit && <div role="alert" className={NOTE}>{error}</div>}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <Card className="h-full min-w-0 gap-0 overflow-hidden p-0">
          {head('Empresas e fundos')}
          <div>
            {order(tickers.map(t => t.ticker), pending.tickers).map(t => row('issuer', t, issuers.get(t),
              <span className={AV} style={ico(classColor(cls.get(t) ?? ''))} aria-hidden>{t.slice(0, 4)}</span>, pending.tickers.includes(t)))}
          </div>
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Preenchido ao importar a Posição da B3 em Configurações › Importar arquivos (razão social e CNPJ de ações, ETFs e fundos). O que você editar aqui não é sobrescrito.</p>
        </Card>
        <Card className="h-full min-w-0 gap-0 overflow-hidden p-0">
          {head('Corretoras', 'nomes como vêm das notas e da B3')}
          {brokerCodes.length === 0 ? <div className="px-4 py-2.5 text-xs text-muted-foreground">Nenhuma corretora nas notas ainda.</div>
            : order(brokerCodes, pending.brokers).map(c => row('broker', c, brokers.get(c), <span className={AV} style={ico(TINT.cinza)} aria-hidden><Landmark size={14} /></span>, pending.brokers.includes(c)))}
        </Card>
      </div>
    </div>
  )
}
