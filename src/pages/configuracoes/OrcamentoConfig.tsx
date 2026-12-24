import { useRef, useState } from 'react'
import { DEFAULT_PJ } from '../../db/orcamentoRepo'
import type { IncomeSource } from '../../domain/records'
import { cltNet, cltTabelaAno, pjNet, sourceNet } from '../../domain/orcamento'
import { formatBRL, monthOf } from '../../domain/money'
import { decodeStatement } from '../../import/ofx'
import { ORCAMENTO_CSV_EXEMPLO, parseOrcamentoCsv } from '../../import/orcamentoCsv'
import { CopyButton } from '../declaracao/Copy'
import { todayISO, useData } from '../../state/DataProvider'
import { orcamentoImportSummary, saveSourceForm, validateSource, type SourceForm } from './build'
import { Select } from '../../ui/Select'
import { errText } from '../../domain/text'
import { Money } from '@/components/Money'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const num = (x: number) => String(x).replace('.', ',')
const money = (c: number) => (c / 100).toFixed(2).replace('.', ',')
const brl = (c: number) => formatBRL(c).replace(/^R\$\s*/, '')

// fonte nova abre como CLT, o caso mais comum; os percentuais da PJ são só um ponto de partida
const NEW: SourceForm = { name: '', kind: 'clt', gross: '', proLabore: num(DEFAULT_PJ.proLaborePct), irpj: num(DEFAULT_PJ.irpjPct), inss: num(DEFAULT_PJ.inssPct), contabilidade: '', outros: '', net: '', dependents: '', das: '' }
const toForm = (s: IncomeSource): SourceForm => ({
  ...NEW, name: s.name, kind: s.kind, gross: s.grossCents == null ? '' : money(s.grossCents), contabilidade: money(s.contabilidadeCents), outros: money(s.outrosCents),
  net: s.netCents == null ? '' : money(s.netCents), dependents: String(s.dependents), das: s.dasCents ? money(s.dasCents) : '',
  // MEI guarda os percentuais zerados: trocar para PJ começa do padrão
  ...(s.kind === 'mei' ? {} : { proLabore: num(s.proLaborePct), irpj: num(s.irpjPct), inss: num(s.inssPct) }),
})
const KIND_LABEL: Record<IncomeSource['kind'], string> = { clt: 'CLT', pj: 'PJ', mei: 'MEI', fixo: 'valor fixo' }

export function ImportarOrcamento() {
  const { api, orcamento } = useData()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)

  const importFile = async (file: File) => {
    setBusy(true); setResult(null); setError(null)
    try { setResult(orcamentoImportSummary(await api.orcamentoCsv.importOrcamentoCsv(parseOrcamentoCsv(decodeStatement(await file.arrayBuffer()))))) } catch (e) { setError(`Não foi possível importar ${file.name}: ${errText(e)}`) }
    try { await orcamento.reload() } catch (e) { setError(`Não foi possível recarregar os dados: ${errText(e)}`) }
    setBusy(false)
  }

  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Importar orçamento (CSV)</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Uma linha por item com as colunas <b className="text-foreground">mes</b> (AAAA-MM), <b className="text-foreground">tipo</b> (receita, fixa, variavel ou meta; variavel e meta viram o limite dos variáveis e a meta de investir do mês), <b className="text-foreground">nome</b> e <b className="text-foreground">valor</b>, separadas por ponto e vírgula.
          Salve sua planilha nesse formato como CSV. Pode importar de novo: o que já existe no mês é pulado.
        </p>
      </div>
      <pre className="rounded-md bg-muted/40 px-3 py-2 font-mono text-xs whitespace-pre-wrap text-muted-foreground">{ORCAMENTO_CSV_EXEMPLO}</pre>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>Escolher arquivo…</Button>
        <CopyButton text={ORCAMENTO_CSV_EXEMPLO} label="Copiar exemplo" what="exemplo de CSV" />
      </div>
      <Input ref={input} type="file" accept=".csv,.txt" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
      {busy && <p className="text-xs text-muted-foreground">Importando…</p>}
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {result && <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">Última importação<br />{result}</div>}
    </Card>
  )
}

export function FontesRenda() {
  const { api, orcamento } = useData()
  const sources = orcamento.data.sources
  const [form, setForm] = useState<SourceForm | null>(null)
  const [editing, setEditing] = useState<IncomeSource | null>(null) // null com form aberto = fonte nova
  const [del, setDel] = useState<IncomeSource | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const open = (s: IncomeSource | null) => { setEditing(s); setForm(s ? toForm(s) : NEW); setError(null); setMsg(null); setDel(null) }
  const set = (k: keyof SourceForm) => (e: { target: { value: string } }) => setForm(f => f && { ...f, [k]: e.target.value })

  const month = monthOf(todayISO()), year = Number(month.slice(0, 4)), tabelaAno = cltTabelaAno(year)
  let preview: ReturnType<typeof pjNet> | null = null
  let clt: ReturnType<typeof cltNet> | null = null
  try {
    const v = form && form.kind !== 'fixo' ? validateSource(form) : null
    if (v?.kind === 'pj' || v?.kind === 'mei') preview = pjNet(v.grossCents!, v)
    if (v?.kind === 'clt') clt = cltNet(v.grossCents!, v.dependents, v.outrosCents, year)
  } catch { /* inválido: sem prévia */ }

  const salvar = async () => {
    if (!form) return
    setBusy(true); setError(null)
    try {
      const n = await saveSourceForm(api.orcamentoRepo, validateSource(form), editing, monthOf(todayISO()), setEditing)
      setMsg(`Fonte salva. ${n} ${n === 1 ? 'entrada deste mês e dos próximos foi recalculada' : 'entradas deste mês e dos próximos foram recalculadas'}.`)
      setForm(null); setEditing(null)
      await orcamento.reload()
    } catch (e) {
      setError(errText(e))
      try { await orcamento.reload() } catch { /* o erro principal já está na tela */ }
    }
    setBusy(false)
  }

  const apagar = async (s: IncomeSource) => {
    setBusy(true); setError(null)
    try { await api.orcamentoRepo.deleteSource(s.id); setDel(null); setMsg(null); await orcamento.reload() }
    catch (e) { setError(`Não foi possível apagar a fonte: ${errText(e)}`) }
    setBusy(false)
  }

  const field = (label: string, k: keyof SourceForm, w = 110) => (
    <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">{label}<Input className="h-8" style={{ width: w }} value={form![k]} onChange={set(k)} /></Label>
  )

  return (
    <Card className="gap-3 p-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-foreground">Fontes de renda</h2><Button size="sm" variant="ghost" disabled={busy} onClick={() => open(null)}>+ Fonte de renda</Button></div>
        <p className="mt-1 text-xs text-muted-foreground">As entradas do orçamento podem usar uma fonte. Mudar uma fonte recalcula este mês e os próximos; meses que já passaram ficam como estão.</p>
      </div>
      {sources.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma fonte ainda.</p> : (
        <div className="overflow-hidden rounded-md border" role="region" aria-label="Tabela com rolagem horizontal" tabIndex={0}>
          <Table className="min-w-[520px] text-sm">
            <TableHeader><TableRow><TableHead>Fonte</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Bruto</TableHead><TableHead className="text-right">Líquido/mês</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {sources.map(s => (
                <TableRow key={s.id}>
                  <TableCell>{s.name}</TableCell>
                  <TableCell><Badge variant="outline" className="text-muted-foreground">{KIND_LABEL[s.kind]}</Badge></TableCell>
                  <TableCell className="text-right">{s.grossCents == null ? <span className="text-muted-foreground">—</span> : <Money cents={s.grossCents} />}</TableCell>
                  <TableCell className="text-right"><Money cents={sourceNet(s, month)} /></TableCell>
                  <TableCell className="text-right"><span className="inline-flex gap-1"><Button size="xs" variant="ghost" disabled={busy} onClick={() => open(s)}>editar</Button><Button size="xs" variant="ghost" disabled={busy} onClick={() => { setDel(s); setForm(null); setMsg(null) }}>apagar</Button></span></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {del && (
        <div className="rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2.5 text-sm text-s-duvida">
          Apagar a fonte "{del.name}"? As entradas que usam essa fonte ficam com o último valor.
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setDel(null)}>Cancelar</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void apagar(del)}>Apagar</Button>
          </div>
        </div>
      )}
      {form && (
        <div className="flex flex-col gap-2 rounded-lg border bg-background/50 p-3.5">
          <p className="text-xs text-muted-foreground">{editing ? <>Editando <b className="text-foreground">{editing.name}</b></> : 'Nova fonte de renda'}</p>
          <div className="flex flex-wrap items-end gap-3">
            {field('Nome', 'name', 180)}
            <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Tipo</span>
              <Select ariaLabel="Tipo" value={form.kind} onChange={v => setForm({ ...form, kind: v as SourceForm['kind'] })} options={(Object.keys(KIND_LABEL) as IncomeSource['kind'][]).map(k => ({ value: k, label: KIND_LABEL[k] }))} />
            </div>
            {form.kind === 'fixo' ? field('Líquido do mês (R$)', 'net') : field('Bruto (R$)', 'gross')}
          </div>
          {form.kind === 'pj' && (
            <>
              <div className="flex flex-wrap items-end gap-3">
                {field('Pró-labore (% do bruto)', 'proLabore', 90)}
                {field('Imposto sobre o faturamento (DAS/IRPJ) %', 'irpj', 90)}
                {field('INSS (% do pró-labore)', 'inss', 90)}
                {field('Contabilidade (R$)', 'contabilidade', 90)}
                {field('Outros descontos (R$)', 'outros', 90)}
              </div>
              {preview && (
                <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                  Líquido: <b className="text-foreground">R$ {brl(preview.netCents)}</b> (pró-labore {brl(preview.proLaboreCents)} · imposto {brl(preview.irpjCents)} · INSS {brl(preview.inssCents)} · contabilidade {brl(preview.contabilidadeCents)} · outros {brl(preview.outrosCents)})
                </div>
              )}
              <p className="text-xs text-muted-foreground">Simples Nacional (DAS), lucro presumido ou outro regime: informe a alíquota efetiva sobre o faturamento. Pró-labore 0 se você não retira pró-labore.</p>
            </>
          )}
          {form.kind === 'mei' && (
            <>
              <div className="flex flex-wrap items-end gap-3">
                {field('DAS do mês (R$)', 'das', 90)}
                {field('Outros descontos (R$)', 'outros', 90)}
              </div>
              {preview && (
                <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                  Líquido: <b className="text-foreground">R$ {brl(preview.netCents)}</b> (DAS {brl(preview.dasCents)}{preview.outrosCents > 0 && ` · outros ${brl(preview.outrosCents)}`})
                </div>
              )}
              <p className="text-xs text-muted-foreground">O DAS do MEI é um valor fixo por mês (já inclui o INSS); confira o valor do ano no Portal do Empreendedor.</p>
            </>
          )}
          {form.kind === 'clt' && (
            <>
              <div className="flex flex-wrap items-end gap-3">
                {field('Dependentes (IRRF)', 'dependents', 90)}
                {field('Outros descontos (R$)', 'outros', 110)}
              </div>
              {clt && (
                <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                  Líquido: <b className="text-foreground">R$ {brl(clt.netCents)}</b> (INSS {brl(clt.inssCents)} · IRRF {brl(clt.irrfCents)}{clt.outrosCents > 0 && ` · outros ${brl(clt.outrosCents)}`}) · FGTS de {brl(clt.fgtsCents)} depositado pela empresa, fora do líquido
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                INSS e IRRF pelas tabelas de {tabelaAno}{tabelaAno === 2026 && ', com a isenção até R$ 5.000'}.{tabelaAno !== year && ` A tabela de ${year} ainda não está no app: usando a tabela de ${tabelaAno}.`} Outros descontos: plano de saúde, VT, VR… do seu holerite.
              </p>
            </>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setForm(null)}>Cancelar</Button>
            <Button size="sm" disabled={busy} onClick={() => void salvar()}>{busy ? 'Salvando…' : 'Salvar'}</Button>
          </div>
          <p className="text-xs text-muted-foreground">Tipo "valor fixo" pede só o líquido do mês (freela recorrente, aluguel recebido…). Apagar uma fonte mantém as entradas que a usavam, com o último valor.</p>
        </div>
      )}
      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      {msg && <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">{msg}</div>}
    </Card>
  )
}
