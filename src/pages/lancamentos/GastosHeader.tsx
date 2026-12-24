import { TriangleAlert, Upload } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { formatCents } from '../../domain/money'
import { importStatement } from '../../import/extrato'
import { detectCsvPreset, parseExtratoCsv, parseMappedCsv, sniffCsv, type CsvMapping, type CsvPreset, type CsvSniff } from '../../import/extratoCsv'
import { decodeStatement, parseOfx, type ParsedStatement } from '../../import/ofx'
import { useData } from '../../state/DataProvider'
import { Select } from '../../ui/Select'
import { duplicateAccountWarning } from './build'
import { MonthNav } from '../../ui/MonthNav'
import type { SectionId } from '../configuracoes/secoes'
import { brDay, errText } from '../../domain/text'

const PRESET_LABEL: Record<CsvPreset, string> = { 'nubank-conta': 'Nubank', mercadopago: 'Mercado Pago' }

/** Cabeçalho de Resumo e Lançamentos: o mês como título, um resumo embaixo, Importar extrato e a linha de avisos. */
export function GastosHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  const { gastos: { data, month, setMonth, lastSyncResult } } = useData()
  const imp = useExtratoImport()
  const [open, setOpen] = useState(false)
  const avisos = [...(lastSyncResult?.errors ?? []).map(e => `${e.label} não sincronizou (${e.message})`), ...duplicateAccountWarning(data.accounts, data.txns)]
  return (
    <>
      <PageHeader className="mb-3" title={<span className="flex items-center"><span className="sr-only">{title}: </span><span className="-ml-2 [&_[aria-haspopup=dialog]]:text-kpi [&_[aria-haspopup=dialog]]:font-bold"><MonthNav month={month} onChange={setMonth} /></span></span>}
        subtitle={subtitle} actions={imp.button} />
      {avisos.length > 0 && (
        <div role="status" className="mb-3 flex flex-wrap items-start gap-2 rounded-lg border border-s-duvida/40 bg-s-duvida/10 px-3 py-2 text-xs text-foreground">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-s-duvida" aria-hidden />
          <b>{avisos.length === 1 ? '1 aviso' : `${avisos.length} avisos`}:</b>
          {open ? <ul className="w-full list-disc pl-5">{avisos.map(a => <li key={a}>{a}</li>)}</ul> : <span className="min-w-0 flex-1 truncate">{avisos.join(' · ')}</span>}
          <Button variant="link" size="xs" className="h-auto p-0" onClick={() => setOpen(!open)}>{open ? 'Fechar' : 'Ver'}</Button>
        </div>
      )}
      {imp.panel}
    </>
  )
}

function useExtratoImport() {
  const { db, reload } = useData()
  const input = useRef<HTMLInputElement>(null)
  const [csv, setCsv] = useState<{ text: string; preset: CsvPreset; file: string; label: string } | null>(null)
  const [mapped, setMapped] = useState<Mapped | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (file: string, parse: () => ParsedStatement) => {
    setBusy(true)
    try {
      const r = await importStatement(db, parse())
      setSummary(`${file}: ${r.inserted} novos · ${r.skipped} já existiam`)
      setCsv(null); setMapped(null)
    } catch (e) { setError(`Não foi possível importar ${file}: ${errText(e)}`) }
    try { await reload() } catch (e) { setError(`Não foi possível recarregar os dados: ${errText(e)}`) }
    setBusy(false)
  }

  const pick = async (f: File) => {
    setCsv(null); setMapped(null); setSummary(null); setError(null)
    try {
      const text = decodeStatement(await f.arrayBuffer())
      if (/\.ofx$/i.test(f.name)) return await save(f.name, () => parseOfx(text))
      const preset = detectCsvPreset(text)
      if (preset) return setCsv({ text, preset, file: f.name, label: PRESET_LABEL[preset] })
      const sniff = sniffCsv(text)
      setMapped({ text, sniff, mapping: sniff.mapping, file: f.name, label: sniff.preset === 'nubank-cartao' ? 'Nubank cartão' : '' })
    } catch (e) { setError(`Não foi possível ler ${f.name}: ${errText(e)}`) }
  }

  return {
    button: (
      <>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}><Upload aria-hidden /><span className="max-sm:sr-only">Importar extrato</span></Button>
        <Input ref={input} type="file" accept=".ofx,.csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f) }} />
      </>
    ),
    panel: (error || csv || mapped || summary) && (
      <div className="mb-3 flex flex-col gap-2">
        {error && <Note tone="error">{error}</Note>}
        {csv && (
          <Card className="gap-3 p-4 text-sm">
            <p>{csv.file}: extrato do {PRESET_LABEL[csv.preset]}. Dê um nome para a conta (os lançamentos ficam nela).</p>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Nome da conta"><Input autoFocus value={csv.label} onChange={e => setCsv({ ...csv, label: e.target.value })} /></Field>
              <Button variant="outline" disabled={busy} onClick={() => setCsv(null)}>Cancelar</Button>
              <Button disabled={busy || !csv.label.trim()} onClick={() => void save(csv.file, () => parseExtratoCsv(csv.text, csv.preset, csv.label.trim()))}>{busy ? 'Importando…' : 'Importar'}</Button>
            </div>
          </Card>
        )}
        {mapped && <CsvMapper m={mapped} busy={busy} onChange={setMapped} onCancel={() => setMapped(null)}
          onImport={() => void save(mapped.file, () => parseMappedCsv(mapped.text, mapped.sniff, mapped.mapping, mapped.label.trim()))} />}
        {summary && <Note>Última importação: {summary}</Note>}
      </div>
    ),
  }
}

function Note({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return <div role={tone ? 'alert' : 'status'} className={cn('rounded-lg border px-3 py-2 text-xs', tone ? 'border-destructive/40 bg-destructive/10 text-foreground' : 'bg-muted/40 text-muted-foreground')}>{children}</div>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-w-40 flex-col gap-1.5"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>
}

type Mapped = { text: string; sniff: CsvSniff; mapping: CsvMapping; file: string; label: string }

/** CSV sem formato conhecido: o usuário diz qual coluna é o quê; a prévia mostra as primeiras linhas já lidas. */
function CsvMapper({ m, busy, onChange, onCancel, onImport }: { m: Mapped; busy: boolean; onChange(m: Mapped): void; onCancel(): void; onImport(): void }) {
  const cols = [{ value: '-1', label: '— nenhuma —' }, ...m.sniff.header.map((h, i) => ({ value: String(i), label: h || `coluna ${i + 1}` }))]
  const pick = (k: 'date' | 'description' | 'amount' | 'debit' | 'credit', label: string) => (
    <Field label={label}><Select small ariaLabel={label} value={String(m.mapping[k])} onChange={v => onChange({ ...m, mapping: { ...m.mapping, [k]: Number(v) } })} options={cols} /></Field>
  )
  // o nome da conta não muda a leitura: digitá-lo não relê o arquivo
  const { preview, problem } = useMemo((): { preview: ParsedStatement | null; problem: string | null } => {
    try { return { preview: parseMappedCsv(m.text, m.sniff, m.mapping, 'CSV'), problem: null } } catch (e) { return { preview: null, problem: errText(e) } }
  }, [m.text, m.sniff, m.mapping])
  return (
    <Card className="gap-3 p-4 text-sm">
      <p>{m.file}: escolha as colunas (formatos de data dd/mm/aaaa e aaaa-mm-dd; vírgula ou ponto decimal são detectados sozinhos).</p>
      <div className="flex flex-wrap items-end gap-2">
        {pick('date', 'Data')}{pick('description', 'Descrição')}{pick('amount', 'Valor')}
        {m.mapping.amount < 0 && <>{pick('debit', 'Débito')}{pick('credit', 'Crédito')}</>}
        <div className="flex items-center gap-2 pb-2">
          <Checkbox id="csv-positivas" checked={m.mapping.expensesPositive} onCheckedChange={v => onChange({ ...m, mapping: { ...m.mapping, expensesPositive: v === true } })} />
          <Label htmlFor="csv-positivas" className="text-xs font-normal">despesas vêm positivas (fatura de cartão)</Label>
        </div>
      </div>
      {problem ? <p className="text-xs text-destructive">{problem}</p> : preview && (
        <p className="text-xs text-muted-foreground">
          {preview.rows.length} lançamentos. {preview.rows.slice(0, 3).map(r => `${brDay(r.date)} ${r.description} ${formatCents(r.amountCents)}`).join(' · ')}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Nome da conta"><Input value={m.label} onChange={e => onChange({ ...m, label: e.target.value })} /></Field>
        <Button variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button>
        <Button disabled={busy || !!problem || !m.label.trim()} onClick={onImport}>{busy ? 'Importando…' : 'Importar'}</Button>
      </div>
    </Card>
  )
}

export function GastosVazio({ onOpenSettings }: { onOpenSettings(at?: SectionId): void }) {
  return (
    <Card className="mt-2 gap-2 p-5 text-sm text-muted-foreground">
      <p>Nenhum lançamento ainda.</p>
      <p>Conecte seus bancos em <Button variant="link" className="h-auto p-0" onClick={() => onOpenSettings('contas')}>Configurações › Contas conectadas</Button> ou
        use "Importar extrato" acima (OFX, ou CSV de qualquer banco: você escolhe as colunas).</p>
    </Card>
  )
}
