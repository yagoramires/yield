import { useEffect, useRef, useState } from 'react'
import type { Api } from '../../cloud/remote'
import { type Note } from '../../db/repo'
import { formatCents } from '../../domain/money'
import type { AssetType } from '../../domain/types'
import { parseSinacorNote, type NoteDraft } from '../../import/sinacorPdf'
import { extractPdfText, PdfPasswordError } from '../../import/pdfText'
import { ASSET_TYPES, DUP_MSG, draftToSave, FEE_FIELDS, noteNet, type Built } from './build'
import { Select } from '../../ui/Select'
import { brDate, errText } from '../../domain/text'
import { cn } from '@/lib/utils'
import { CarregandoLinhas } from '@/components/Carregando'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const ERR = 'rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive'
const INFO = 'rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'
const NUM = 'text-right font-mono tabular-nums'

interface Entry { draft: NoteDraft; askBroker: boolean; dup: boolean; resolved: { ticker: string; assetType: AssetType | '' }[]; remember: boolean[]; done: boolean }

/** `files`: PDFs já escolhidos ou soltos na área de importação; são lidos ao abrir. */
interface Props { api: Api; notes: Note[]; files?: File[]; onSave(built: Built): Promise<string | null>; onClose(): void }

export function PdfImport({ api, notes, files, onSave, onClose }: Props) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [idx, setIdx] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [pwd, setPwd] = useState<{ file: File; rest: File[]; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async (files: File[], password?: string) => {
    setBusy(true)
    const found: Entry[] = []
    const problems: string[] = []
    for (const [n, file] of files.entries()) {
      try {
        const drafts = parseSinacorNote(await extractPdfText(new Uint8Array(await file.arrayBuffer()), password))
        if (!drafts.length) problems.push(`${file.name}: nenhuma nota no padrão SINACOR encontrada.`)
        for (const d of drafts) {
          const dup = d.broker !== null && notes.some(x => (x.broker === d.broker && x.number === d.number && x.tradeDate === d.tradeDate) || x.sourceKey === `pdf:${d.broker}:${d.number}`)
          const resolved = await Promise.all(d.items.map(async it => ({ ticker: it.ticker ?? (await api.repo.getAlias(it.spec)) ?? '', assetType: it.assetType ?? '' as const })))
          found.push({ draft: d, askBroker: d.broker === null, dup, resolved, remember: d.items.map(() => true), done: false })
        }
      } catch (e) {
        if (e instanceof PdfPasswordError) { setPwd({ file, rest: files.slice(n + 1), text: '' }); break }
        problems.push(`${file.name}: ${errText(e)}`)
      }
    }
    setEntries(prev => { const all = [...prev, ...found]; if (!prev.length) setIdx(0); return all })
    setError(problems.join(' ') || null)
    setBusy(false)
  }

  // uma vez só (o StrictMode monta duas vezes em dev)
  const started = useRef(false)
  useEffect(() => { if (files?.length && !started.current) { started.current = true; void load(files) } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (i: number, fn: (e: Entry) => Entry) => setEntries(es => es.map((e, n) => (n === i ? fn(e) : e)))
  const cur = entries[idx]

  const save = async () => {
    let built: Built
    try { built = draftToSave(cur.draft, cur.resolved) } catch (e) { return setError(errText(e)) }
    const err = await onSave(built)
    if (err === DUP_MSG) { setError(null); return upd(idx, e => ({ ...e, dup: true })) }
    if (err) return setError(err)
    // apelidos só depois de salvar a nota: o que veio sem ticker e o usuário pediu para lembrar
    for (const [k, it] of cur.draft.items.entries()) if (!it.ticker && cur.remember[k]) await api.repo.saveAlias(it.spec, cur.resolved[k].ticker)
    setError(null); upd(idx, e => ({ ...e, done: true }))
  }

  let net: number | null = null
  let fees: number[] = []
  if (cur) try { const b = draftToSave(cur.draft, cur.resolved); net = noteNet(b.trades); fees = b.trades.map(t => t.feesCents) } catch { /* rascunho incompleto: sem prévia */ }

  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Importar nota em PDF (padrão SINACOR)</h2><Button variant="ghost" size="xs" className="text-muted-foreground" onClick={onClose}>fechar</Button></div>
      <Input type="file" accept="application/pdf" multiple disabled={busy} aria-label="Notas em PDF" className="h-9 max-w-sm text-xs" onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) void load(fs) }} />
      {pwd && (
        <div className={cn(INFO, 'flex flex-wrap items-center gap-2')}>
          <span>{pwd.file.name} está protegido por senha (normalmente os 5 primeiros dígitos do CPF).</span>
          <Input className="h-8 w-36" type="password" aria-label="Senha do PDF" autoFocus value={pwd.text} onChange={e => setPwd({ ...pwd, text: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { const p = pwd; setPwd(null); void load([p.file, ...p.rest], p.text) } }} />
          <Button size="xs" onClick={() => { const p = pwd; setPwd(null); void load([p.file, ...p.rest], p.text) }}>Abrir</Button>
          <Button size="xs" variant="ghost" onClick={() => setPwd(null)}>Pular</Button>
        </div>
      )}
      {error && <div role="alert" className={ERR}>{error}</div>}
      {busy && <CarregandoLinhas label="Lendo o PDF…" />}
      {cur && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">Nota {cur.draft.number} · {cur.askBroker ? <Input className="h-8 w-36" placeholder="corretora" aria-label="Corretora" value={cur.draft.broker ?? ''} onChange={e => upd(idx, x => ({ ...x, draft: { ...x.draft, broker: e.target.value } }))} /> : cur.draft.broker} · {brDate(cur.draft.tradeDate)}</b>
            {entries.length > 1 && <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Button variant="ghost" size="icon-xs" aria-label="Nota anterior" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>‹</Button> {idx + 1} de {entries.length} <Button variant="ghost" size="icon-xs" aria-label="Próxima nota" disabled={idx === entries.length - 1} onClick={() => setIdx(idx + 1)}>›</Button>
            </span>}
          </div>
          {cur.askBroker && !cur.done && <div role="alert" className={ERR}>Não deu para ler a corretora no cabeçalho da nota: escreva o nome dela (ex. XP, Rico).</div>}
          {cur.dup && <div className={INFO}>Já importada: essa nota já existe e não será salva de novo.</div>}
          {cur.done && <div className={INFO}>Nota salva.</div>}
          {cur.draft.items.some((_, k) => !cur.resolved[k].ticker || !cur.resolved[k].assetType) && <div role="alert" className={ERR}>Há itens sem ticker ou sem tipo: preencha antes de salvar.</div>}
          <div className="overflow-hidden rounded-md border" role="region" aria-label="Tabela com rolagem horizontal" tabIndex={0}>
            <Table className="min-w-[640px]">
              <TableHeader><TableRow><TableHead>C/V</TableHead><TableHead>Especificação</TableHead><TableHead>Tipo</TableHead><TableHead>Ticker</TableHead><TableHead className="text-right">Qtd</TableHead><TableHead className="text-right">Preço</TableHead><TableHead className="text-right">Taxa rateada</TableHead></TableRow></TableHeader>
              <TableBody>
                {cur.draft.items.map((it, k) => (
                  <TableRow key={k}>
                    <TableCell>{it.side}</TableCell><TableCell className="text-muted-foreground">{it.spec}</TableCell>
                    <TableCell><Select small ariaLabel="Tipo do ativo" value={cur.resolved[k].assetType} onChange={v => upd(idx, x => ({ ...x, resolved: x.resolved.map((r, n) => (n === k ? { ...r, assetType: v as AssetType | '' } : r)) }))}
                      options={[{ value: '', label: '— tipo —' }, ...ASSET_TYPES.map(t => ({ value: t, label: t }))]} /></TableCell>
                    <TableCell>
                      {it.ticker ? it.ticker : (
                        <span className="flex items-center gap-2">
                          <Input className="h-8 w-20" placeholder="ticker" aria-label="Ticker" value={cur.resolved[k].ticker} onChange={e => upd(idx, x => ({ ...x, resolved: x.resolved.map((r, n) => (n === k ? { ...r, ticker: e.target.value.toUpperCase() } : r)) }))} />
                          <Label className="gap-1.5 text-xs font-normal text-muted-foreground"><Checkbox checked={cur.remember[k]} onCheckedChange={v => upd(idx, x => ({ ...x, remember: x.remember.map((r, n) => (n === k ? v === true : r)) }))} /> lembrar</Label>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={NUM}>{it.qty}</TableCell><TableCell className={NUM}>{formatCents(it.priceCents)}</TableCell><TableCell className={cn(NUM, 'text-muted-foreground')}>{fees[k] === undefined ? '—' : formatCents(fees[k])}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <h3 className="text-sm font-semibold text-foreground">Taxas lidas</h3>
          <p className="text-sm text-muted-foreground">{FEE_FIELDS.map(([k, name]) => `${name} ${formatCents(cur.draft.fees[k])}`).join(' · ')}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">{net !== null && <>Líquido calculado: <b className={cn('font-mono tabular-nums', net < 0 ? 'text-destructive' : 'text-pos')}>{formatCents(net)}</b>{cur.draft.settleDate && ` para ${brDate(cur.draft.settleDate)}`} · confira com o PDF</>}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { const rest = entries.filter((_, n) => n !== idx); setEntries(rest); setIdx(Math.max(0, Math.min(idx, rest.length - 1))) }}>{cur.done ? 'Remover da lista' : 'Descartar'}</Button>
              <Button size="sm" disabled={cur.dup || cur.done} onClick={() => void save()}>Salvar nota</Button>
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
