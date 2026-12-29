import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DARF_CODE } from '../domain/darf'
import { formatBRL, formatCents, editCents } from '../domain/money'
import { todayISO, useData } from '../state/DataProvider'
import { buildOpeningLoss, buildPayment, dayTradeMonths, incompleteWarnings, groupByYear, irrfSaldo, isEmptyMonth, lastDayOfMonth, lossCarry, openCounts, prejuizoUsado, type ImpostoRow, type OpeningLossForm, type PaymentForm } from './imposto/build'
import { CopyButton } from './declaracao/Copy'
import { AnoNav } from '../ui/AnoNav'
import { DateField } from '../ui/DateField'
import { brDate, errText } from '../domain/text'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Barra } from '@/components/Barra'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Faixa } from '@/components/Faixa'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Linhas } from '@/components/Linhas'
import { Money } from '@/components/Money'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useViewMode } from '../ui/mode'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const SICALC = 'https://sicalc.receita.economia.gov.br/sicalc/principal'
const MON = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const monLabel = (m: string) => `${MON[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`
const NOTA_SEM_NOTA = 'Comprou antes do período do relatório da B3? Lance a compra em Notas › Operação sem nota (data, quantidade e preço médio) ou a nota da corretora, se tiver.'
const MON_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const mesLongo = (m: string) => MON_LONG[Number(m.slice(5)) - 1]
const ISENCAO_CENTS = 2_000_000
const NOTE = 'rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive'
const WARN = 'rounded-2xl bg-aviso px-4 py-3 text-sm text-s-duvida'
const FIELD = 'grid gap-1.5 text-xs font-normal text-muted-foreground'

/** o que ainda falta pagar do mês */
const falta = ({ darf: d }: ImpostoRow) => (d.status === 'pago' ? 0 : d.status === 'pago_a_menor' ? d.complementCents : d.darfCents)

/** Situação do mês num selo; mês sem DARF diz por quê, em cinza. */
function Situacao({ r }: { r: ImpostoRow }) {
  const { darf: d, tax: t } = r
  const dia = d.dueDate ? brDate(d.dueDate).slice(0, 5) : ''
  if (d.status === 'pago') return <Badge variant="ok">pago{d.payment && ` em ${brDate(d.payment.paidAt).slice(0, 5)}`}</Badge>
  if (d.status === 'pago_a_menor') return <Badge variant="aviso">falta {formatCents(d.complementCents)}</Badge>
  if (d.status === 'em_aberto') return <Badge variant="erro">venceu {dia}</Badge>
  if (d.status === 'a_vencer') return <Badge variant="aviso">vence {dia}</Badge>
  if (t.incomplete) return <Badge variant="aviso">falta nota</Badge>
  if (d.status === 'acumulado' && d.taxCents > 0) return <span className="text-xs text-muted-foreground">menos de R$ 10, soma no próximo</span>
  return <span className="text-xs text-muted-foreground">{t.comum.exemptProfitCents > 0 ? 'isento' : t.comum.resultCents < 0 || t.fii.resultCents < 0 ? 'prejuízo' : 'sem imposto'}</span>
}

/** O imposto das vendas, mês a mês. `topo`: onde o ano aparece no cabeçalho de "Imposto de Renda". */
export function Imposto({ topo }: { topo: HTMLElement | null }) {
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
  const [mes, setMes] = useState<string | null>(null) // mês aberto no card de baixo
  const [todos, setTodos] = useState(false) // mostra também os meses com venda e sem imposto

  const { darfs, tax, replay } = derived
  // anos do mais novo para o mais antigo; só os que tiveram alguma venda
  const allGroups = groupByYear(tax, darfs.rows).filter(g => g.rows.some(r => !isEmptyMonth(r)))
  const yearIdx = Math.max(0, allGroups.findIndex(g => g.year === yearSel))
  const group = allGroups[yearIdx]
  const byMonth = new Map((group?.rows ?? []).map(r => [r.darf.month, r]))
  const nowMonth = todayISO().slice(0, 7)
  const rows = group?.rows ?? []
  const dtMonths = dayTradeMonths(replay.warnings)
  // na lista: o que teve imposto e o que precisa de atenção; o resto com venda abre em "Ver os outros"
  // 'acumulado' segue nos meses seguintes até juntar R$ 10: só o mês que gerou o imposto importa
  const importa = (r: ImpostoRow) => r.darf.darfCents > 0 || (r.darf.status === 'acumulado' && r.darf.taxCents > 0) || !!r.darf.payment || r.tax.incomplete || dtMonths.has(r.darf.month)
  const comVenda = rows.filter(r => !isEmptyMonth(r) || importa(r))
  const principais = comVenda.filter(importa)
  const lista = todos ? comVenda : principais
  const mesesDoAno = group?.year === nowMonth.slice(0, 4) ? Number(nowMonth.slice(5)) : 12
  // aberto: o escolhido; senão o DARF a pagar mais recente; senão o primeiro da lista
  const sel = (mes && byMonth.get(mes)) || rows.find(r => falta(r) > 0) || principais[0] || comVenda[0]
  const paidYear = rows.reduce((s, r) => s + (r.darf.payment?.principalCents ?? 0), 0)
  const abertos = rows.filter(r => falta(r) > 0)
  const dueYear = abertos.reduce((s, r) => s + falta(r), 0)
  const proxima = abertos.map(r => r.darf.dueDate).filter(x => x !== null).sort()[0]
  const venceu = !!proxima && proxima < todayISO()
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

  const irAno = (i: number) => { setYearSel(allGroups[i].year); setMes(null); setTodos(false) }

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      {topo && group && createPortal(<AnoNav year={group.year} onPrev={yearIdx < allGroups.length - 1 ? () => irAno(yearIdx + 1) : undefined} onNext={yearIdx > 0 ? () => irAno(yearIdx - 1) : undefined} />, topo)}
      {error && <div role="alert" className={NOTE}>{error}</div>}
      {!simples && darfs.openCents + darfs.openIncompleteCents > 0 && (
        <div className={NOTE}>DARF em aberto: {formatBRL(darfs.openCents)} em {plural(counts.complete)}{counts.incomplete > 0 && <>, mais {formatBRL(darfs.openIncompleteCents)} em {plural(counts.incomplete)} com notas faltando (o valor pode estar errado)</>}. Código {DARF_CODE}.</div>
      )}
      {darfs.orphanPayments.map(p => (
        <div className={NOTE} key={p.month}>
          Pagamento sem DARF correspondente, revise: {monLabel(p.month)}, pago em {brDate(p.paidAt)}, principal {formatBRL(p.principalCents)}.{' '}
          <Button variant="link" size="xs" className="h-auto p-0 text-destructive underline" onClick={() => setConfirm(`o-${p.month}`)}>desfazer</Button>
        </div>
      ))}

      {!group || !sel ? <Card><p className="text-sm text-muted-foreground">Nenhuma venda apurada ainda. Lance notas ou importe a Negociação da B3 em Configurações.</p></Card> : (
        <>
          <Faixa items={[
            { label: 'Falta pagar', value: <Money cents={dueYear} />, sub: abertos.length === 0 ? (paidYear > 0 ? `tudo pago em ${group.year}` : `nada a pagar em ${group.year}`) : `${abertos.length === 1 ? '1 DARF' : `${abertos.length} DARFs`}${proxima ? `, ${abertos.length > 1 ? 'a primeira ' : ''}${venceu ? 'venceu' : 'vence'} em ${brDate(proxima)}` : ''}` },
            { label: 'Já pago', value: <Money cents={paidYear} />, sub: `em ${group.year}` },
            { label: 'Retido na fonte', value: <Money cents={irrfSaldo(rows[0].tax)} />, sub: rows[0].darf.month.endsWith('-12') ? 'para abater na declaração' : 'para abater' },
          ]} />

          <Card className="gap-0">
            <h2 className="mb-1 text-base font-semibold">Meses com imposto</h2>
            {lista.map(r => {
              const on = r === sel
              return (
                <Button key={r.darf.month} variant="ghost" aria-pressed={on} onClick={() => setMes(r.darf.month)}
                  className={cn('-mx-3 flex h-auto justify-start gap-3 rounded-2xl px-3 py-2.5 text-left', on && 'bg-muted hover:bg-muted dark:hover:bg-muted')}>
                  <span className="min-w-0 flex-1 truncate font-semibold">{mesLongo(r.darf.month)}</span>
                  {dtMonths.has(r.darf.month) && <Badge variant="aviso">day trade</Badge>}
                  <Situacao r={r} />
                  <Money plain cents={r.darf.darfCents} className="min-w-14 shrink-0 text-right font-semibold" />
                </Button>
              )
            })}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {principais.length === 0 ? <span>Nenhum mês de {group.year} teve imposto.</span>
                : mesesDoAno > principais.length && <span>{mesesDoAno - principais.length === 1 ? 'No outro mês' : `Nos outros ${mesesDoAno - principais.length} meses`} não teve imposto.</span>}
              {comVenda.length > principais.length && <Button variant="link" size="xs" className="h-auto p-0" aria-expanded={todos} onClick={() => setTodos(!todos)}>{todos ? 'Esconder os sem imposto' : `Ver ${comVenda.length - principais.length === 1 ? 'o que teve venda' : `os ${comVenda.length - principais.length} que tiveram venda`}`}</Button>}
            </div>
          </Card>

          {(() => {
            const d = sel.darf, t = sel.tax, m = d.month
            const l = lossCarry(t), lossUsed = prejuizoUsado(t), irrf = t.comum.irrfUsedCents + t.fii.irrfUsedCents
            const sales = t.stockSalesCents
            const lucro = (nome: string, c: number): [ReactNode, ReactNode] => [`${c < 0 ? 'Prejuízo' : 'Lucro'} com ${nome}`, <Money cents={c} sign={c > 0 ? '+' : c < 0 ? '−' : undefined} className="font-semibold" />]
            return (
              <Card className="gap-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">{mesLongo(m)} de {m.slice(0, 4)}</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Situacao r={sel} />
                    {t.incomplete && d.darfCents > 0 && <Badge variant="aviso">falta nota</Badge>}
                    {dtMonths.has(m) && <Badge variant="aviso">day trade</Badge>}
                  </div>
                </div>
                <Money cents={d.darfCents} className="cifra-g mt-2 block text-2xl font-semibold tracking-tight sm:text-3xl" />
                <p className="mt-1 text-sm text-muted-foreground">{d.darfCents > 0 ? <span className="inline-flex items-center gap-1">DARF {DARF_CODE}{d.dueDate && `, ${d.dueDate < todayISO() ? 'venceu' : 'vence'} em ${brDate(d.dueDate)}`}<CopyButton text={DARF_CODE} what="código do DARF" /></span> : 'Nenhum DARF para pagar neste mês.'}</p>
                <Linhas className="mt-2" items={[
                  lucro('FIIs', t.fii.resultCents),
                  t.fii.taxDueCents > 0 && ['Imposto de 20% sobre FIIs', <Money cents={t.fii.taxDueCents} className="font-semibold" />],
                  lucro('ações, ETFs e BDRs', t.comum.resultCents),
                  t.comum.taxDueCents > 0 && ['Imposto de 15% sobre ações, ETFs e BDRs', <Money cents={t.comum.taxDueCents} className="font-semibold" />],
                  lossUsed > 0 && ['Prejuízo descontado', <Money cents={lossUsed} sign="−" className="font-semibold" />],
                  irrf > 0 && ['Retido na fonte, já abatido', <Money cents={irrf} sign="−" className="font-semibold" />],
                  [<>Prejuízo guardado para abater{l.comum + l.fii > 0 && <span className="block text-xs">Ações e ETFs {formatBRL(l.comum)}, FIIs {formatBRL(l.fii)}. Um não desconta o outro.</span>}</>, <Money cents={l.comum + l.fii} className="font-semibold" />],
                ]} />
                <div className="flex flex-col gap-2 border-t pt-3.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-muted-foreground">Vendas de ações no mês, isentas até R$ 20 mil</span><Money plain cents={sales} className="shrink-0 font-semibold" /></div>
                  <Barra real={sales} plan={ISENCAO_CENTS} label="Isenção de R$ 20 mil usada" />
                  <p className="text-xs text-muted-foreground">{sales > ISENCAO_CENTS ? 'Passou de R$ 20 mil: o lucro de ações paga 15%.' : m === nowMonth ? `Dá para vender mais ${formatBRL(ISENCAO_CENTS - sales)} em ações sem imposto.` : `Não passou de R$ 20 mil${t.comum.exemptProfitCents > 0 ? ': o lucro de ações ficou isento' : ''}.`} ETF, FII e BDR não têm essa isenção.</p>
                </div>
                {t.incomplete && <div className={cn(WARN, 'mt-4')}>
                  Posição insuficiente em {incompleteWarnings(replay.warnings, m).map(w => `${w.ticker} (${w.kind === 'evento_sem_posicao' ? 'evento sem posição, ' : ''}${brDate(w.date).slice(0, 5)})`).join(', ')}: faltam notas antes destas datas. {NOTA_SEM_NOTA}
                </div>}
                {dtMonths.has(m) && <div className={cn(WARN, 'mt-4')}>
                  Day trade em {replay.warnings.filter(w => w.kind === 'day_trade' && w.date.startsWith(m)).map(w => `${w.ticker} (${brDate(w.date).slice(0, 5)})`).join(', ')}: não apurado aqui, o imposto pode estar errado.
                </div>}
                {open === m ? (
                  <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-muted p-4">
                    <p className="text-sm text-muted-foreground">
                      Período de apuração {brDate(lastDayOfMonth(m))}, principal {formatBRL(d.darfCents)}, vencimento {d.dueDate ? brDate(d.dueDate) : 'sem data'}.
                      {d.status === 'em_aberto' && <><br />Pagamento em atraso: calcule multa e juros no SicalcWeb da Receita.</>}
                      {d.status === 'pago_a_menor' && <><br />Complementar substitui o pagamento do mês: informe o principal total pago.</>}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">SicalcWeb: <span className="break-all select-all">{SICALC}</span> <Button size="xs" variant="outline" onClick={() => void copy()}>Copiar link</Button> {copied && <span>{copied}</span>}</div>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="grid gap-1.5"><span className="text-xs text-muted-foreground">Data do pagamento</span><DateField ariaLabel="Data do pagamento" value={form.paidAt} onChange={v => setForm({ ...form, paidAt: v })} /></div>
                      <Label className={FIELD}>Principal<Input className="w-28" inputMode="decimal" value={form.principal} onChange={e => setForm({ ...form, principal: e.target.value })} /></Label>
                      <Label className={FIELD}>Total pago (com multa e juros)<Input className="w-28" inputMode="decimal" value={form.total} onChange={e => setForm({ ...form, total: e.target.value })} onKeyDown={e => e.key === 'Enter' && void pay(m)} /></Label>
                    </div>
                    {formError && <div role="alert" className="text-sm text-destructive">{formError}</div>}
                    <div className="flex flex-wrap gap-2"><Button onClick={() => void pay(m)}>Salvar</Button><Button variant="outline" onClick={() => setOpen(null)}>Cancelar</Button></div>
                  </div>
                ) : (d.darfCents > 0 || d.payment) && (
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    {d.darfCents > 0 && d.status !== 'pago' && <Button onClick={() => startPay(sel)}>{d.status === 'pago_a_menor' ? 'Complementar' : 'Marcar como pago'}</Button>}
                    {d.payment && <Button variant="outline" onClick={() => setConfirm(m)}>Desfazer pagamento</Button>}
                    {d.darfCents > 0 && <CopyButton text={editCents(d.darfCents)} label="Copiar valor" what="valor do DARF" />}
                  </div>
                )}
              </Card>
            )
          })()}
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 text-xs text-muted-foreground sm:flex-1">Cobre só renda variável na B3: ações, FIIs, ETFs e BDRs. Cripto e dólar não entram na conta, e day trade não é apurado.</p>
        <Button variant="outline" size="sm" onClick={startOpening}>Prejuízo de antes da B3{data.openingLoss ? ', informado' : ''}</Button>
      </div>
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
