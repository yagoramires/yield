import { Pencil } from 'lucide-react'
import { useState } from 'react'
import type { Broker, Issuer } from '../../domain/records'
import { useData } from '../../state/DataProvider'
import { LetterGlyph } from '../../ui/CategoryIcon'
import { errText } from '../../domain/text'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Edit = { kind: 'issuer' | 'broker'; key: string; name: string; cnpj: string }

/** Empresas (por ticker) e corretoras (pelo nome das notas), com as pendências do ano primeiro. */
export function Cadastro({ issuers, brokers, tickers, brokerCodes, pending, onChanged }: {
  issuers: Map<string, Issuer>; brokers: Map<string, Broker>; tickers: string[]; brokerCodes: string[]
  pending: { tickers: string[]; brokers: string[] }; onChanged(): Promise<void>
}) {
  const { api } = useData()
  const [edit, setEdit] = useState<Edit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (!edit) return
    setBusy(true)
    try {
      if (edit.kind === 'issuer') await api.irRepo.saveIssuer({ ticker: edit.key, name: edit.name, cnpj: edit.cnpj })
      else await api.irRepo.saveBroker({ code: edit.key, name: edit.name, cnpj: edit.cnpj })
      await onChanged(); setEdit(null); setError(null)
    } catch (e) { setError(errText(e)) }
    setBusy(false)
  }

  const order = (keys: string[], missing: string[]) => [...new Set([...missing, ...keys])]
  const form = (e: Edit) => (
    <div className="mt-1.5 flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
        <Input aria-label="Razão social" placeholder="Razão social" autoFocus value={e.name} onChange={x => setEdit({ ...e, name: x.target.value })} />
        <Input aria-label="CNPJ" placeholder="CNPJ" value={e.cnpj} onChange={x => setEdit({ ...e, cnpj: x.target.value })} onKeyDown={x => x.key === 'Enter' && void save()} />
      </div>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => { setEdit(null); setError(null) }}>Cancelar</Button><Button size="sm" disabled={busy} onClick={() => void save()}>Salvar</Button></div>
      {error && <div role="alert" className="text-sm text-destructive">{error}</div>}
    </div>
  )

  const row = (kind: Edit['kind'], key: string, current: Issuer | Broker | undefined, missing: boolean) => {
    const editing = edit?.kind === kind && edit.key === key
    return (
      <div key={key} className={cn('-mx-3 flex items-start gap-3 rounded-2xl px-3 py-2.5', editing && 'bg-muted')}>
        <LetterGlyph name={key} size={32} />
        <div className="flex min-w-0 flex-1 flex-col">
          {editing ? <><b className="text-sm text-foreground">{key}</b>{edit && form(edit)}</> : <>
            <div className="truncate text-sm font-semibold text-foreground">{current?.name ?? key}</div>
            <div className="truncate text-xs text-muted-foreground">{kind === 'issuer' || current ? <span>{key}</span> : null}{current ? <span>, {current.cnpj}</span> : <span className={missing ? 'text-s-duvida' : ''}>{kind === 'issuer' ? ', ' : ''}sem CNPJ cadastrado</span>}</div>
          </>}
        </div>
        {!editing && (
          <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Editar ${key}`} onClick={() => { setEdit({ kind, key, name: current?.name ?? '', cnpj: current?.cnpj ?? '' }); setError(null) }}><Pencil aria-hidden /></Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {error && !edit && <div role="alert" className="text-sm text-destructive">{error}</div>}
      <section>
        <h3 className="mb-1 text-base font-semibold">Empresas e fundos</h3>
        {order(tickers, pending.tickers).map(t => row('issuer', t, issuers.get(t), pending.tickers.includes(t)))}
        <p className="mt-2 text-xs text-muted-foreground">Preenchido ao importar a Posição da B3 em Configurações › Importar arquivos (razão social e CNPJ de ações, ETFs e fundos). O que você editar aqui não é sobrescrito.</p>
      </section>
      <section>
        <h3 className="mb-1 text-base font-semibold">Corretoras</h3>
        {brokerCodes.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma corretora nas notas ainda.</p>
          : order(brokerCodes, pending.brokers).map(c => row('broker', c, brokers.get(c), pending.brokers.includes(c)))}
      </section>
    </div>
  )
}
