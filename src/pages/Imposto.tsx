import { BadgePercent, ChevronLeft, ChevronRight, Info, TrendingDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { DARF_CODE, type DarfStatus } from '../domain/darf'
import { formatBRL, formatCents, editCents } from '../domain/money'
import { todayISO, useData } from '../state/DataProvider'
import { buildOpeningLoss, buildPayment, dayTradeMonths, incompleteWarnings, groupByYear, irrfToDeclare, isEmptyMonth, lastDayOfMonth, lossCarry, openCounts, prejuizoUsado, type ImpostoRow, type OpeningLossForm, type PaymentForm } from './imposto/build'
import { CopyButton } from './declaracao/Copy'
import { DateField } from '../ui/DateField'
import { brDate, errText } from '../domain/text'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { KpiCard } from '@/components/KpiCard'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { useViewMode } from '../ui/mode'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

const SICALC = 'https://sicalc.receita.economia.gov.br/sicalc/principal'
const MON = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const monLabel = (m: string) => `${MON[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`
const NOTA_SEM_NOTA = 'Comprou antes do período do relatório da B3? Lance a compra em Notas › Operação sem nota (data, quantidade e preço médio) ou a nota da corretora, se tiver.'
const MON_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const ISENCAO_CENTS = 2_000_000
// quadrado do mês: pago verde, a pagar amarelo, sem imposto apagado, futuro tracejado
type Estado = 'pago' | 'pagar' | 'falta' | 'nada' | 'futuro'
const SQUARE: Record<Estado, string> = {
  pago: 'border-pos/40 bg-pos/10 text-pos dark:border-pos/40 dark:bg-pos/10', pagar: 'border-s-duvida/40 bg-s-duvida/10 text-s-duvida dark:border-s-duvida/40 dark:bg-s-duvida/10',
  falta: 'border-destructive/40 text-destructive dark:border-destructive/40', nada: 'text-muted-foreground', futuro: 'border-dashed text-muted-foreground dark:border-dashed',
}
const LEGEND: [Estado, string][] = [['pagar', 'A pagar'], ['pago', 'Pago'], ['nada', 'Sem imposto'], ['falta', 'Falta nota'], ['futuro', 'Ainda não chegou']]
const squareText = (st: Estado, r: ImpostoRow | undefined) => {
  if (!r || st === 'futuro') return '—'
  if (st === 'pago' || st === 'pagar') return formatCents(r.darf.darfCents)
  if (st === 'falta') return 'falta nota'
  if (r.tax.comum.exemptProfitCents > 0) return 'isento'
  if (r.tax.comum.resultCents < 0 || r.tax.fii.resultCents < 0) return 'prejuízo'
  if (r.darf.status === 'acumulado') return '< R$ 10'
  return isEmptyMonth(r) ? '—' : 'sem imposto'
}
const TONE = { none: 'text-muted-foreground', bad: 'border-destructive/40 text-destructive', ok: 'border-pos/40 text-pos', warn: 'border-s-duvida/40 text-s-duvida' }
const STATUS: Record<DarfStatus, { label: string; cls: keyof typeof TONE }> = {
  sem_imposto: { label: 'sem imposto', cls: 'none' }, acumulado: { label: 'acumulado (< R$ 10)', cls: 'none' }, a_vencer: { label: 'a vencer', cls: 'none' },
  em_aberto: { label: 'em aberto', cls: 'bad' }, pago: { label: 'pago', cls: 'ok' }, pago_a_menor: { label: 'pago a menor', cls: 'warn' },
}
const NOTE = 'rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive'
const WARN = 'rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida'
const INFO = 'rounded-md border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground'
const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'
const Pill = ({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) => <Badge variant="outline" className={TONE[tone]}>{children}</Badge>

/** `embedded`: dentro de "Imposto de Renda", que já tem o título. */
export function Imposto({ embedded = false }: { embedded?: boolean }) {
  const { data, derived, api, reload } = useData()
  const [opening, setOpening] = useState<OpeningLossForm | null>(null) // formulário do prejuízo inicial aberto
  const [openingError, setOpeningError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null) // mês com o formulário de pagamento aberto
  const [form, setForm] = useState<PaymentForm>({ paidAt: '', principal: '', total: '' })
  const [formError, setFormError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const [yearSel, setYearSel] = useState<string | null>(null)
  const [mes, setMes] = useState<string | null>(null) // mês aberto embaixo dos quadrados

  const { darfs, tax, replay } = derived
  // anos do mais novo para o mais antigo; só os que tiveram alguma venda
  const allGroups = groupByYear(tax, darfs.rows).filter(g => g.rows.some(r => !isEmptyMonth(r)))
  const yearIdx = Math.max(0, allGroups.findIndex(g => g.year === yearSel))
  const group = allGroups[yearIdx]
  const byMonth = new Map((group?.rows ?? []).map(r => [r.darf.month, r]))
  const nowMonth = todayISO().slice(0, 7)
  const estado = (m: string, r: ImpostoRow | undefined): Estado =>
    m > nowMonth ? 'futuro' : !r ? 'nada' : r.darf.status === 'pago' ? 'pago' : r.darf.darfCents > 0 ? 'pagar' : r.tax.incomplete ? 'falta' : 'nada'
  // aberto: o escolhido; senão o DARF a pagar mais recente; senão o último mês com venda
  const sel = (mes && byMonth.get(mes)) || group?.rows.find(r => estado(r.darf.month, r) === 'pagar') || group?.rows.find(r => !isEmptyMonth(r))
  const paidYear = (group?.rows ?? []).reduce((s, r) => s + (r.darf.payment?.principalCents ?? 0), 0)
  const dueYear = (group?.rows ?? []).filter(r => r.darf.status !== 'pago').reduce((s, r) => s + (r.darf.status === 'pago_a_menor' ? r.darf.complementCents : r.darf.darfCents), 0)
  const dtMonths = dayTradeMonths(replay.warnings)
  const confirmTitle = confirm === 'opening' ? 'Remover o prejuízo informado?' : confirm?.startsWith('o-') ? 'Desfazer este pagamento?' : confirm ? `Desfazer o pagamento de ${monLabel(confirm)}?` : ''
  const confirmAction = () => { if (confirm === 'opening') void saveOpening(null); else if (confirm) void undo(confirm.replace(/^o-/, '')) }

  const counts = openCounts(darfs.rows)
  const plural = (n: number) => `${n} ${n === 1 ? 'mês' : 'meses'}`
  const simples = useViewMode() === 'simples'

  const startPay = (r: ImpostoRow) => {
    // Complementar substitui o pagamento do mês: o principal sugerido é o DARF inteiro.
    setForm({ paidAt: '', principal: editCents(r.darf.darfCents), total: editCents(r.darf.darfCents) }); setFormError(null); setOpen(r.darf.month)
  }
  const pay = async (month: string) => {
    try {
      await api.repo.savePayment(buildPayment(month, form))
      await reload(); setOpen(null); setFormError(null)
    } catch (e) { setFormError(e instanceof Error && !e.message.includes('SQL') ? e.message : `Não foi possível salvar: ${errText(e)}`) }
  }
  const undo = async (month: string) => {
    try { await api.repo.deletePayment(month); await reload(); setConfirm(null); setError(null) } catch (e) { setError(`Não foi possível desfazer: ${errText(e)}`) }
  }
  const startOpening = () => {
    const o = data.openingLoss
    setOpening(o ? { month: `${o.month.slice(5)}/${o.month.slice(0, 4)}`, comum: o.comumCents === null ? '' : editCents(o.comumCents), fii: o.fiiCents === null ? '' : editCents(o.fiiCents) } : { month: '', comum: '', fii: '' }); setOpeningError(null)
  }
  const saveOpening = async (v: OpeningLossForm | null) => {
    try { await api.repo.saveOpeningLoss(v && buildOpeningLoss(v)); await reload(); setOpening(null); setConfirm(null) }
    catch (e) { setOpeningError(e instanceof Error && !e.message.includes('SQL') ? e.message : `Não foi possível salvar: ${errText(e)}`) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(SICALC); setCopied('Link copiado.') } catch { setCopied('Não foi possível copiar. Selecione o link e copie à mão.') }
  }

  return (
    <div className="flex flex-col gap-4">
      {!embedded && <PageHeader title="Imposto" className="mb-0" />}
      {!simples && <div className={WARN}>Cobre só renda variável na B3 (ações, FIIs, ETFs e BDRs). Cripto e dólar não entram. Day trade não é apurado.</div>}
      <div className="flex items-center justify-end gap-1">
        {simples && <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="O que entra no cálculo"><Info aria-hidden /></Button></TooltipTrigger>
            <TooltipContent className="max-w-72 text-xs">
              Cobre só renda variável na B3 (ações, FIIs, ETFs e BDRs). Cripto e dólar não entram. Day trade não é apurado. DARF código {DARF_CODE}.
              Marcar como pago pede a data e o principal pago (multa e juros à parte); complementar substitui o pagamento do mês.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>}
        <Button size="sm" variant="ghost" onClick={startOpening}>Prejuízo de antes da B3{data.openingLoss ? ' · informado' : ''}</Button>
      </div>
      {error && <div role="alert" className={NOTE}>{error}</div>}
      {!simples && darfs.openCents + darfs.openIncompleteCents > 0 && (
        <div className={NOTE}>DARF em aberto: {formatBRL(darfs.openCents)} em {plural(counts.complete)}{counts.incomplete > 0 && <> · mais {formatBRL(darfs.openIncompleteCents)} em {plural(counts.incomplete)} com notas faltando (o valor pode estar errado)</>}. Código {DARF_CODE}.</div>
      )}
      {darfs.orphanPayments.map(p => (
        <div className={NOTE} key={p.month}>
          Pagamento sem DARF correspondente — revise: {monLabel(p.month)}, pago em {brDate(p.paidAt)}, principal {formatBRL(p.principalCents)}.{' '}
          <Button variant="link" size="xs" className="h-auto p-0 text-destructive underline" onClick={() => setConfirm(`o-${p.month}`)}>desfazer</Button>
        </div>
      ))}

      {!group ? <div className={INFO}>Nenhuma venda apurada ainda. Lance notas ou importe a Negociação da B3 em Configurações.</div> : (
        <>
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="icon-sm" aria-label="Ano anterior" disabled={yearIdx >= allGroups.length - 1} onClick={() => { setYearSel(allGroups[yearIdx + 1].year); setMes(null) }}><ChevronLeft aria-hidden /></Button>
                <CardTitle className="font-mono text-sm tabular-nums">{group.year}</CardTitle>
                <Button variant="ghost" size="icon-sm" aria-label="Próximo ano" disabled={yearIdx <= 0} onClick={() => { setYearSel(allGroups[yearIdx - 1].year); setMes(null) }}><ChevronRight aria-hidden /></Button>
              </div>
              <span className="truncate font-mono text-xs tabular-nums text-muted-foreground">pago {formatBRL(paidYear)} · a pagar {formatBRL(dueYear)}{(() => { const ir = irrfToDeclare(tax).find(x => x.year === group.year); return ir ? ` · IRRF a declarar ${formatBRL(ir.cents)}` : '' })()}</span>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="grid auto-rows-fr grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {MON.map((label, i) => {
                  const m = `${group.year}-${String(i + 1).padStart(2, '0')}`
                  const r = byMonth.get(m)
                  const st = estado(m, r)
                  return (
                    <Button key={m} variant="outline" disabled={!r || st === 'futuro' || isEmptyMonth(r)} aria-pressed={sel?.darf.month === m} aria-label={`${label}: ${squareText(st, r)}`}
                      className={cn('h-full min-w-0 flex-col items-stretch gap-0.5 px-1.5 py-2 text-left font-normal', SQUARE[st], sel?.darf.month === m && 'ring-2 ring-ring')}
                      onClick={() => setMes(m)}>
                      <span className="truncate text-xs">{label.toLowerCase()}</span>
                      <span className="truncate font-mono text-2xs tabular-nums">{squareText(st, r)}</span>
                    </Button>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {LEGEND.map(([st, label]) => <span key={st} className="flex items-center gap-1.5"><Badge variant="outline" className={cn('size-3 p-0', SQUARE[st])} aria-hidden />{label}</span>)}
              </div>
            </CardContent>
          </Card>

          {sel && (() => {
            const d = sel.darf, t = sel.tax, m = d.month
            const urgent = d.status === 'em_aberto' || d.status === 'pago_a_menor'
            const l = lossCarry(t)
            const lossUsed = prejuizoUsado(t)
            const sales = t.stockSalesCents
            const line = (label: ReactNode, value: ReactNode) => <div className="flex min-w-0 items-center justify-between gap-3 border-t py-1.5 text-sm first:border-t-0"><span className="min-w-0 truncate text-muted-foreground">{label}</span><span className="shrink-0 font-mono tabular-nums text-foreground">{value}</span></div>
            const signed = (c: number) => (c === 0 ? '—' : <span className={c > 0 ? 'text-pos' : 'text-destructive'}>{c > 0 ? '+' : ''}{formatCents(c)}</span>)
            return (
              <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
                <Card className="h-full min-w-0">
                  <CardHeader className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <CardDescription className="truncate text-xs">{MON_LONG[Number(m.slice(5)) - 1]} de {m.slice(0, 4)}</CardDescription>
                      <Money cents={d.darfCents} className={cn('truncate text-kpi font-semibold tracking-tight', urgent ? 'text-destructive' : 'text-foreground')} />
                      <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                        <span className="truncate">DARF código {DARF_CODE}{d.dueDate && ` · vence ${brDate(d.dueDate)}`}</span>
                        <CopyButton text={DARF_CODE} what="código do DARF" />
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <Pill tone={STATUS[d.status].cls}>{d.status === 'pago' && d.payment ? `pago ${brDate(d.payment.paidAt).slice(0, 5)}` : d.status === 'pago_a_menor' ? `falta ${formatCents(d.complementCents)}` : STATUS[d.status].label}</Pill>
                      {t.incomplete && <Pill tone="warn">incompleto</Pill>}
                      {dtMonths.has(m) && <Pill tone="warn">day trade</Pill>}
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-3">
                    <div className="flex flex-col">
                      {line('Resultado ações, ETFs e BDRs', signed(t.comum.resultCents))}
                      {line('Resultado FII', signed(t.fii.resultCents))}
                      {line('Prejuízo descontado', lossUsed === 0 ? '—' : `−${formatCents(lossUsed)}`)}
                      {line(`IR comum ${formatCents(t.comum.taxDueCents)} · FII ${formatCents(t.fii.taxDueCents)}`, `IRRF −${formatCents(t.comum.irrfUsedCents + t.fii.irrfUsedCents)}`)}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex min-w-0 items-center justify-between gap-3 text-sm"><span className="truncate text-muted-foreground">Vendas de ações no mês</span><span className="shrink-0 font-mono tabular-nums text-foreground">{formatBRL(sales)} <span className="text-xs text-muted-foreground">de R$ 20.000</span></span></div>
                      <Progress value={Math.min(100, sales / (ISENCAO_CENTS / 100))} aria-label="Isenção de R$ 20 mil usada" className="h-1.5 bg-muted" />
                    </div>
                    <div className={INFO}>ETF, FII e BDR não têm a isenção de R$ 20 mil: o lucro paga sempre (15%, FII 20%). A isenção vale só para vendas de ações.</div>
                    {t.incomplete && <div className={WARN}>
                      Posição insuficiente em {incompleteWarnings(replay.warnings, m).map(w => `${w.ticker} (${w.kind === 'evento_sem_posicao' ? 'evento sem posição, ' : ''}${brDate(w.date).slice(0, 5)})`).join(', ')}: faltam notas antes destas datas. {NOTA_SEM_NOTA}
                    </div>}
                    {dtMonths.has(m) && <div className={WARN}>
                      Day trade em {replay.warnings.filter(w => w.kind === 'day_trade' && w.date.startsWith(m)).map(w => `${w.ticker} (${brDate(w.date).slice(0, 5)})`).join(', ')}: não apurado aqui, o imposto pode estar errado.
                    </div>}
                    {open === m ? (
                      <div className="flex flex-col gap-2.5 rounded-lg border p-4">
                        <p className="text-sm text-muted-foreground">
                          Período de apuração {brDate(lastDayOfMonth(m))} · principal {formatBRL(d.darfCents)} · vencimento {d.dueDate ? brDate(d.dueDate) : '—'}
                          {d.status === 'em_aberto' && <><br />Pagamento em atraso: calcule multa e juros no SicalcWeb da Receita</>}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">SicalcWeb: <span className="font-mono break-all select-all">{SICALC}</span> <Button size="xs" variant="outline" onClick={() => void copy()}>Copiar link</Button> {copied && <span>{copied}</span>}</div>
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Data do pagamento</span><DateField ariaLabel="Data do pagamento" value={form.paidAt} onChange={v => setForm({ ...form, paidAt: v })} /></div>
                          <Label className={FIELD}>Principal<Input className="w-28" inputMode="decimal" value={form.principal} onChange={e => setForm({ ...form, principal: e.target.value })} /></Label>
                          <Label className={FIELD}>Total pago (com multa e juros)<Input className="w-28" inputMode="decimal" value={form.total} onChange={e => setForm({ ...form, total: e.target.value })} onKeyDown={e => e.key === 'Enter' && void pay(m)} /></Label>
                        </div>
                        {formError && <div role="alert" className={NOTE}>{formError}</div>}
                        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(null)}>Cancelar</Button><Button size="sm" onClick={() => void pay(m)}>Salvar</Button></div>
                      </div>
                    ) : (
                      <div className="mt-auto flex flex-wrap items-center justify-end gap-2">
                        {d.darfCents > 0 && <CopyButton text={editCents(d.darfCents)} label="Copiar valor" what="valor do DARF" />}
                        {d.payment && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setConfirm(m)}>Desfazer pagamento</Button>}
                        {d.darfCents > 0 && d.status !== 'pago' && <Button size="sm" onClick={() => startPay(sel)}>{d.status === 'pago_a_menor' ? 'Complementar' : 'Marcar como pago'}</Button>}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <div className="grid h-full min-w-0 auto-rows-fr items-stretch gap-4">
                  <KpiCard about="guardado" icon={<BadgePercent />} label="Isenção usada no mês" value={<Money cents={sales} />} progress={sales / (ISENCAO_CENTS / 100)}
                    sub={sales > ISENCAO_CENTS ? 'passou de R$ 20 mil: o lucro de ações paga 15%' : `dá pra vender mais ${formatBRL(ISENCAO_CENTS - sales)} em ações sem imposto`} />
                  <KpiCard about="perda" icon={<TrendingDown />} label="Prejuízo acumulado" value={<Money cents={l.comum + l.fii} />} sub={`ações e ETF ${formatBRL(l.comum)} · FII ${formatBRL(l.fii)} · um não desconta o outro`} />
                </div>
              </div>
            )
          })()}
        </>
      )}

      {!simples && <div className={INFO}>Marcar como pago pede a data e o valor pago (principal; multa e juros à parte, se pagou atrasado). Complementar substitui o pagamento do mês: informe o principal total pago.</div>}
      <Dialog open={opening !== null} onOpenChange={o => { if (!o) setOpening(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Prejuízo de antes do relatório da B3</DialogTitle>
            <DialogDescription>
              {data.openingLoss
                ? <>Em {monLabel(data.openingLoss.month)}: comum {data.openingLoss.comumCents === null ? 'o calculado' : formatBRL(data.openingLoss.comumCents)} · FII {data.openingLoss.fiiCents === null ? 'o calculado' : formatBRL(data.openingLoss.fiiCents)}. Entra como prejuízo a compensar nesse mês.</>
                : <>A Negociação da B3 só cobre os últimos anos. Se você já tinha prejuízo a compensar, informe o saldo uma vez (da última declaração ou da sua planilha) e o mês em que ele vale.</>}
            </DialogDescription>
          </DialogHeader>
          {opening && (
            <div className="grid grid-cols-3 gap-3">
              <Label className={FIELD}>Mês (mm/aaaa)<Input placeholder="01/2019" value={opening.month} onChange={e => setOpening({ ...opening, month: e.target.value })} /></Label>
              <Label className={FIELD} title="ações, ETFs e BDRs">Comum (R$)<Input inputMode="decimal" value={opening.comum} onChange={e => setOpening({ ...opening, comum: e.target.value })} /></Label>
              <Label className={FIELD}>FII (R$)<Input inputMode="decimal" value={opening.fii} onChange={e => setOpening({ ...opening, fii: e.target.value })} onKeyDown={e => e.key === 'Enter' && void saveOpening(opening)} /></Label>
            </div>
          )}
          {openingError && <div role="alert" className={NOTE}>{openingError}</div>}
          <DialogFooter>
            {data.openingLoss && <Button variant="ghost" className="mr-auto text-destructive" onClick={() => setConfirm('opening')}>Remover</Button>}
            <Button variant="outline" onClick={() => setOpening(null)}>Cancelar</Button>
            <Button onClick={() => void saveOpening(opening)}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm !== null} onOpenChange={o => { if (!o) setConfirm(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirmTitle}</AlertDialogTitle></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmAction}>{confirm === 'opening' ? 'Remover' : 'Desfazer'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
