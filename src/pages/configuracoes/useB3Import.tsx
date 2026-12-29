import { Upload } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useRef, useState, type ReactNode } from 'react'
import type { AssetType } from '../../domain/types'
import { parseB3, type B3Import } from '../../import/b3'
import { useData } from '../../state/DataProvider'
import { b3Summary, mergeB3, planilhaReplacedByB3, splitB3, sumB3, typeMap, typesToConfirm } from './build'
import { Select } from '../../ui/Select'
import { errText } from '../../domain/text'
import { Button } from '@/components/ui/button'

const TYPES: AssetType[] = ['FII', 'ETF', 'Ação']

/** Fluxo do extrato da B3, usado em Configurações e em Proventos: `button` abre o arquivo, `panel` mostra confirmação e resumo. */
export function useB3Import(): { button(label: string, variant?: 'default' | 'outline'): ReactNode; panel: ReactNode } {
  const { data, api, reload, refreshQuotesNow } = useData()
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ parsed: B3Import; replaces: number; name: string; types: { ticker: string; type: AssetType }[]; inferred: { ticker: string; type: AssetType }[] } | null>(null)
  const [summary, setSummary] = useState<ReturnType<typeof b3Summary> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (files: File[]) => {
    setPending(null); setSummary(null); setError(null)
    const list: B3Import[] = []
    for (const file of files) {
      try { list.push(parseB3(await file.arrayBuffer(), file.name)) } catch (e) { return setError(`Não foi possível ler ${file.name}: ${errText(e)}`) }
    }
    const parsed = mergeB3(list)
    const name = files.length === 1 ? files[0].name : `${files.length} arquivos`
    if (!parsed.trades.length && !parsed.dividends.length && !parsed.events.length && !parsed.toReview.length && !parsed.ignored && !parsed.checks.length && !parsed.sales.length && !parsed.rfMoves.length && !parsed.rfPositions.length && !parsed.issuers.length) {
      return setError(`Nada encontrado em ${name}. Use os relatórios de Negociação, Proventos Recebidos, Movimentação ou Posição da Área do Investidor da B3.`)
    }
    setPending({ parsed, replaces: planilhaReplacedByB3(data.dividends, parsed.dividends), name, ...(({ ask, inferred }) => ({ types: ask, inferred }))(typesToConfirm(parsed, data.trades, data.dividends)) })
  }

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const types = typeMap(data.trades, [...pending.inferred, ...pending.types])
      const results = []
      for (const part of splitB3(pending.parsed)) results.push(await api.b3.importB3(part, types))
      setSummary(b3Summary(sumB3(results), pending.parsed))
      setPending(null)
    } catch (e) { setError(`Não foi possível importar o extrato: ${errText(e)}. O que já entrou fica salvo; importe de novo para continuar, sem duplicar.`) }
    try { await reload() } catch (e) { setError(`Não foi possível recarregar os dados: ${errText(e)}`) }
    void refreshQuotesNow() // ativo novo já aparece com cotação; falha de rede só deixa as antigas
    setBusy(false)
  }

  const p = pending?.parsed
  return {
    button: (label, variant = 'outline') => (
      <>
        <Button variant={variant} disabled={busy} onClick={() => input.current?.click()}><Upload aria-hidden />{label}</Button>
        <Input ref={input} type="file" accept=".xlsx" multiple className="hidden" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void pick(f) }} />
      </>
    ),
    panel: (error || pending || summary) && (
      <div className="mt-2.5 flex flex-col gap-2 text-sm">
        {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-destructive">{error}</div>}
        {pending && p && (
          <div className="rounded-md border bg-card px-3 py-2.5">
            {pending.name}: {p.trades.length} operações, {p.dividends.length} proventos, {p.events.length} eventos{p.rfMoves.length + p.rfPositions.length > 0 && `, ${p.rfMoves.length} movimentações e ${p.rfPositions.length} títulos de renda fixa`} e {p.toReview.length} itens para revisar.
            {pending.replaces > 0 && <> {pending.replaces === 1 ? '1 provento da planilha será substituído' : `${pending.replaces} proventos da planilha serão substituídos`} pelos do extrato.</>}
            {p.trades.length > 0 && <> A B3 não informa as taxas: as operações entram sem custos; se tiver a nota do dia, ela vale no lugar.</>}
            {pending.inferred.length > 0 && (
              <div className="mt-2">
                Tipo pelo nome ou pelos proventos: {pending.inferred.map(t => `${t.ticker} ${t.type === 'Ação' ? 'unit' : t.type}`).join(' · ')}
              </div>
            )}
            {pending.types.length > 0 && (
              <div className="mt-2">
                Sem nome nem proventos para saber o tipo; confira (FII, ETF ou unit de ação):
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {pending.types.map((t, i) => (
                    <span key={t.ticker} className="flex items-center gap-1.5 text-muted-foreground">{t.ticker}
                      <Select small ariaLabel={`Tipo de ${t.ticker}`} value={t.type} disabled={busy} onChange={v => setPending({ ...pending, types: pending.types.map((x, j) => (j === i ? { ...x, type: v as AssetType } : x)) })}
                        options={TYPES.map(o => ({ value: o, label: o === 'Ação' ? 'Ação (unit)' : o }))} />
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setPending(null)}>Cancelar</Button>
              <Button size="sm" disabled={busy} onClick={() => void confirm()}>{busy ? 'Importando…' : 'Importar'}</Button>
            </div>
          </div>
        )}
        {summary && (
          <div className="rounded-2xl bg-muted/60 px-4 py-3 text-muted-foreground">
            Última importação<br />{summary.counts}
            {summary.applied.length > 0 && <><br />Eventos aplicados: {summary.applied.join(' · ')}</>}
            {summary.toReview.length > 0 && <><br /><span className="text-s-duvida">Não importados, revise e lance à mão se fizer sentido:</span> {summary.toReview.join(' · ')}</>}
          </div>
        )}
      </div>
    ),
  }
}
