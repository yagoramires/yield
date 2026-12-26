import { Label } from '@/components/ui/label'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowDownLeft, Lock, PiggyBank, Receipt, ShoppingCart, Undo2 } from 'lucide-react'
import { KpiCard } from '@/components/KpiCard'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { Category, Txn } from '../domain/records'
import { addMonths, editCents, monthOf } from '../domain/money'
import { averageByCategory, catGoal, custos, goalsAt, outrasEntradas } from '../domain/orcamento'
import { planKindOf } from '../domain/categoriaPlano'
import { autoItems, buildPlan, canEditMonth, groupItems, guardadoPorMes, guardadoStats, isPaused, monthLines, overrideFor, PARCELAS, resetFrom, SEM, sumItems, type PlanBloco, type PlanItem } from '../domain/planoAuto'
import { withSubscriptionPrice } from '../domain/assinaturas'
import { monthTotals, displayName, NO_FILTER } from '../domain/gastos'
import { suggestForMonth } from '../domain/sugestoes'
import { brDay, errText, monthName, plural } from '../domain/text'
import type { Cents, Month } from '../domain/types'
import { normsOfKey, onCardBill, purchaseOfKey, staleInstallmentLines, withPurchaseCategory, type Purchase } from '../domain/parcelas'
import { linhasDoPlano } from '../domain/potes'
import { dismissedFor } from '../state/autoPlan'
import { todayISO, useData } from '../state/DataProvider'
import { MonthNav } from '../ui/MonthNav'
import { useViewMode } from '../ui/mode'
import type { Option } from '../ui/Select'
import type { SectionId } from './configuracoes/secoes'
import { ApelidoDialog, type Alvo } from './lancamentos/ApelidoDialog'
import { parseMoney } from './notas/build'
import { contaDaSobra, contaDoSaldo, monthProgress, planLines } from './orcamento/build'
import { Bar, PlanoBloco, StatusBadge, type ItemView, type Patch } from './orcamento/PlanoBloco'
import { Potes } from './orcamento/Potes'
import { QuitarParcelas } from './orcamento/QuitarParcelas'
import { liveAccounts, SaldoContas } from './orcamento/SaldoContas'

const lower = (m: Month) => monthName(m).toLowerCase()
const daysIn = (m: Month) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()

/** Lançamentos do mês (compras, ou o que `nome` disser), mais recentes primeiro, para abrir embaixo de uma linha. */
function Compras({ txns, nome = ['compra', 'compras'] }: { txns: Txn[]; nome?: [string, string] }) {
  const { alias } = useData().gastos
  if (!txns.length) return <p className="py-1 text-xs text-muted-foreground">Nenhuma compra neste mês.</p>
  return <>{txns.slice(0, 8).map(t => (
    <div key={t.id} className="flex items-center gap-3 py-1 text-xs">
      <span className="w-11 shrink-0 text-muted-foreground">{brDay(t.date)}</span>
      <span className="min-w-0 flex-1 truncate" title={t.description}>{alias(t.description) ?? displayName(t.description)}{t.pending && <span className="text-muted-foreground"> · pendente</span>}</span>
      <Money cents={Math.abs(t.amountCents)} sign={t.amountCents < 0 ? '−' : '+'} />
    </div>
  ))}{txns.length > 8 && <p className="py-1 text-xs text-muted-foreground">+ {plural(txns.length - 8, ...nome)} · ver em Lançamentos</p>}</>
}

export function Orcamento({ onOpenLancamentos, onOpenSettings, onOpenImposto }: { onOpenLancamentos(): void; onOpenSettings(at?: SectionId): void; onOpenImposto?(): void }) {
  const { api, gastos, orcamento, bens, derived, reload } = useData()
  const { data, plano, reloadPlano, month, setMonth } = orcamento
  const simples = useViewMode() === 'simples'
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState<Alvo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { reloadPlano().catch(e => setError(`Não foi possível ler o plano: ${errText(e)}`)) }, [reloadPlano]) // o que mudou em outro aparelho

  // toda escrita passa por aqui: grava, relê os ajustes e mostra o erro em pt-BR
  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn(); await reloadPlano(); setError(null) } catch (e) { setError(`${what}: ${errText(e)}`) }
    setBusy(false)
  }

  const today = todayISO()
  const editable = canEditMonth(month, today)
  const { txns, categories, accounts } = gastos.data
  const cat = gastos.categorize

  const m = useMemo(() => {
    const byId = new Map(categories.map(c => [c.id, c]))
    const kinds = new Map(categories.map(c => [c.id, planKindOf(c, byId)]))
    const cats = categories.map(c => ({ id: c.id, name: c.name, parentId: c.parentId ?? null }))
    const nameOf = (id: string | null) => categories.find(c => c.id === id)?.name ?? 'Sem categoria'
    const isG = (c: Category) => kinds.get(c.id) === 'guardado'

    const dismissed = dismissedFor(data.dismissed, month)
    const all = monthLines(data, month, ls => suggestForMonth(month, gastos.subscriptions, txns, cat, ls, dismissed, bens.list, today, gastos.purchases))
    // compra quitada não segue nos meses copiados do último planejado, nem espera o plano automático gravar
    const stale = new Set(staleInstallmentLines(all, gastos.purchases, monthOf(today)))
    const base = all.filter(l => !stale.has(l))
    const lines = canEditMonth(month, today) ? withSubscriptionPrice(withPurchaseCategory(base, gastos.purchases, txns, cat), gastos.subscriptions) : base // mês fechado não muda

    // limite automático de cada variável: a meta antiga, se houver, senão a média de 3 meses; entra também o que teve gasto no mês
    const goals = goalsAt(data.goals, month), avgs = averageByCategory(txns, cat, month)
    const spentNow = new Map(monthTotals(txns, [], cat, month).byCategory.map(b => [b.category?.id ?? null, b.cents]))
    const varMap = new Map<string | null, Cents>()
    for (const c of categories) {
      if (kinds.get(c.id) !== 'variavel') continue
      const v = goals.get(catGoal(c.id)) ?? avgs.get(c.id) ?? 0
      if (v > 0 || (spentNow.get(c.id) ?? 0) > 0) varMap.set(c.id, v)
    }
    if ((spentNow.get(null) ?? 0) > 0) varMap.set(null, 0)
    // categoria com ajuste (limite ou meta) entra mesmo sem média, para o ajuste ter onde valer
    const ajustadas = (prefix: string) => new Set(plano.overrides.flatMap(o => (o.key.startsWith(prefix) && byId.has(o.key.slice(prefix.length)) ? [o.key.slice(prefix.length)] : [])))
    for (const id of ajustadas('var:')) if (!varMap.has(id)) varMap.set(id, avgs.get(id) ?? 0)

    // meta automática de cada objetivo: a média do que foi guardado nos 3 meses antes
    const gBy = guardadoPorMes(txns, cat, isG, new Set(data.reservas))
    const gStats = new Map(categories.filter(isG).map(c => [c.id, guardadoStats(gBy.get(c.id), month)]))
    const gAdj = ajustadas('guard:')
    const gMap = new Map([...gStats].filter(([id, s]) => s.avgCents > 0 || s.monthCents !== 0 || plano.targets[id] != null || gAdj.has(id)).map(([id, s]) => [id, s.avgCents]))

    const plan = buildPlan(autoItems(lines, varMap, gMap, nameOf), plano.overrides, month)
    // o apelido é só de exibição: o ajuste gravado na linha continua com o nome dela (`semApelido`)
    const semApelido = new Map(plan.map(i => [i.key, i.name]))
    const aliasOf = (it: PlanItem) => normsOfKey(gastos.purchases, it.line?.sourceKey ?? null).flatMap(n => gastos.data.aliases?.[n] ?? [])[0]
    const of = (b: PlanBloco) => plan.filter(i => i.bloco === b).map(i => ({ ...i, name: aliasOf(i) ?? i.name }))
    const pls = planLines(plan, month)
    const fixedSet = new Set([...kinds].filter(([, k]) => k === 'fixo').map(([id]) => id))
    const real = custos(pls, txns, cat, month, new Map(), fixedSet, gastos.subscriptions)
    const varRows = new Map(real.variaveis.filter(r => r.categoryId === null || kinds.get(r.categoryId) === 'variavel').map(r => [r.categoryId, r]))
    const lineId = (it: PlanItem) => it.line?.id ?? `ov:${it.key}`
    const paid = (it: PlanItem) => real.paid.get(lineId(it))
    const recebidos = outrasEntradas([], txns, accounts, cat, month, { names: gastos.data.ownerNames, companies: gastos.data.companyNames }).reverse()

    const fixos = of('fixo'), variaveis = of('variavel'), guardado = of('guardado'), entradas = of('entrada')
    const plan$ = { ent: sumItems(entradas), fix: sumItems(fixos), var: sumItems(variaveis), guard: sumItems(guardado) }
    const real$ = {
      ent: recebidos.reduce((s, t) => s + t.amountCents, 0),
      fix: fixos.reduce((s, it) => s + (paid(it) ? -paid(it)!.amountCents : 0), 0) + real.fixasCents,
      var: [...varRows.values()].reduce((s, r) => s + r.realCents, 0),
      guard: [...gStats.values()].reduce((s, g) => s + g.monthCents, 0),
    }
    const semCat = txns.filter(t => t.date.slice(0, 7) === month && t.amountCents < 0 && cat(t) === null)
    // potes: tem que ser o mesmo recorte do real$ acima; se mudar um, mude o outro
    const linhas = linhasDoPlano({
      fixos, variaveis, guardado,
      pagoCents: it => (paid(it) ? -paid(it)!.amountCents : 0),
      fixasForaDoPlano: real.fixas,
      varRows: [...varRows.values()],
      guardadoMes: new Map([...gStats].map(([id, s]) => [id, s.monthCents])),
    })
    return { semApelido, aliasOf, linhas, kinds, cats, nameOf, plan, fixos, variaveis, guardado, entradas, plan$, real$, real, varRows, paid, recebidos, gStats, gBy, semCat, isG }
  }, [categories, plano, data, month, txns, cat, gastos.subscriptions, gastos.purchases, gastos.data.ownerNames, gastos.data.companyNames, gastos.data.aliases, accounts, bens.list, today])

  const progress = monthProgress(month, today)
  const gastou = m.real$.fix + m.real$.var, previsto = m.plan$.fix + m.plan$.var
  const renda = m.entradas.length ? m.plan$.ent : m.real$.ent // sem renda prevista no plano, vale a que entrou
  const planoTotal = m.plan$.fix + m.plan$.var + m.plan$.guard
  const past = progress >= 1
  const restam = month === monthOf(today) ? daysIn(month) - Number(today.slice(8, 10)) : null

  // o saldo do banco é o de hoje: só serve para o mês atual; nos outros meses (ou sem banco) a conta é entradas menos saídas
  const { withBal, cartoes, totalCents: saldo, faturaCents } = liveAccounts(gastos.data)
  const peloSaldo = restam !== null && withBal.length > 0
  const cardIds = new Set(restam !== null ? cartoes.map(a => a.id) : [])
  const naFatura = (it: PlanItem) => onCardBill(purchaseOfKey(gastos.purchases, it.line?.sourceKey ?? null), it.line?.installmentCurrent ?? null, today, cardIds)
  const aPagar = m.fixos.filter(i => !m.paid(i) && !naFatura(i))
  const conta = peloSaldo
    ? contaDoSaldo(saldo, faturaCents, sumItems(aPagar), m.plan$, m.real$, progress)
    : contaDaSobra(m.plan$, m.real$, progress)
  const { sobra } = conta
  const jaFoi = (cents: Cents, real: Cents, verbo: string) => cents !== real && <> · {verbo} <Money cents={real} />{!past && ' até agora'}</>
  const devendo = cartoes.filter(a => a.balanceCents! > 0)
  const parcelas = peloSaldo ? [
    { nome: 'Nas contas hoje', cents: saldo, nota: null },
    { nome: 'Fatura aberta do cartão', cents: -faturaCents, nota: devendo.length > 1 && devendo.map(a => <Fragment key={a.id}> · {a.institution} <Money cents={a.balanceCents!} /></Fragment>) },
    { nome: 'Ainda vai entrar', cents: conta.ent, nota: null },
    { nome: 'Fixos a pagar', cents: -conta.fix, nota: <> · {aPagar.slice(0, 3).map(i => i.name).join(', ')}{aPagar.length > 3 && ` e mais ${aPagar.length - 3}`}</> },
    { nome: 'Falta guardar', cents: -conta.guard, nota: null },
  ].filter((p, i) => i === 0 || p.cents !== 0) : [
    { nome: 'Entradas', cents: conta.ent, nota: jaFoi(conta.ent, m.real$.ent, 'entrou') },
    { nome: 'Custos fixos', cents: -conta.fix, nota: jaFoi(conta.fix, m.real$.fix, 'pagou') },
    { nome: 'Custos variáveis', cents: -conta.var, nota: jaFoi(conta.var, m.real$.var, 'gastou') },
    { nome: 'Guardado', cents: -conta.guard, nota: jaFoi(conta.guard, m.real$.guard, 'guardou') },
  ]
  const titulo = peloSaldo ? (sobra < 0 ? 'Falta para pagar as contas do mês' : 'Sobra depois de pagar as contas do mês')
    : past ? (sobra < 0 ? 'Saiu mais do que entrou' : 'Sobrou') : `${sobra < 0 ? 'Vai faltar' : 'Vai sobrar'}, no ritmo atual`

  // compras no cartão: as em aberto (o "Quitar tudo") e as que a pessoa quitou antes de o banco mostrar
  const abertas = gastos.purchases.filter(p => p.open && p.members.some(x => x.date <= today)), quitadas = gastos.purchases.filter(p => p.paidOff)
  const quitar = (ps: Purchase[], day: string | null) => void run(day ? 'Não foi possível quitar' : 'Não foi possível desfazer', async () => {
    await api.gastosRepo.setPurchasesPaidOff(ps.flatMap(p => [...p.keys]), day)
    await reload()
  })

  // escrita do modo editar: o ajuste vale do mês em diante, ou só nele
  const ajuste = (it: PlanItem, onlyMonth: boolean, patch: Parameters<typeof overrideFor>[3] = {}) => overrideFor({ ...it, name: m.semApelido.get(it.key) ?? it.name }, month, onlyMonth, patch)
  const change = (it: PlanItem, patch: Patch, onlyMonth: boolean) => {
    const norms = patch.name === undefined ? [] : normsOfKey(gastos.purchases, it.line?.sourceKey ?? null)
    if (norms.length) return void run('Não foi possível salvar o apelido', async () => { await api.gastosRepo.saveAlias(norms, patch.name!); await reload() })
    void run('Não foi possível salvar o ajuste', () => api.orcamentoRepo.saveOverride(ajuste(it, onlyMonth, patch)))
  }
  const remove = (it: PlanItem, onlyMonth: boolean) => void run('Não foi possível tirar a linha', () => api.orcamentoRepo.saveOverride(ajuste(it, onlyMonth, { removed: true })))
  const move = (it: PlanItem, onlyMonth: boolean) => {
    if (it.since !== month || (it.edited === 'mes') === onlyMonth) return
    void run('Não foi possível mudar o ajuste', async () => {
      await api.orcamentoRepo.deleteOverride({ key: it.key, fromMonth: month, onlyMonth: !onlyMonth })
      await api.orcamentoRepo.saveOverride(ajuste(it, onlyMonth))
    })
  }
  const add = (bloco: PlanBloco, name: string) => void run('Não foi possível criar a linha', () =>
    api.orcamentoRepo.saveOverride({ key: `manual:${crypto.randomUUID()}`, fromMonth: month, onlyMonth: false, removed: false, amountCents: 0, name, categoryId: null, bloco }))
  const voltar = () => void run('Não foi possível voltar ao automático', () => api.orcamentoRepo.resetPlano(resetFrom(plano.overrides, month)))
  const pausar = (it: PlanItem, on: boolean) => void run(on ? 'Não foi possível pausar' : 'Não foi possível retomar', async () => {
    await api.orcamentoRepo.saveOverride(on ? overrideFor(it, month, false, { amountCents: 0 }) : { key: it.key, fromMonth: month, onlyMonth: false, removed: false, amountCents: null, name: null, categoryId: null, bloco: null })
    if (it.edited === 'mes') await api.orcamentoRepo.deleteOverride({ key: it.key, fromMonth: month, onlyMonth: true }) // o "só este mês" valeria por cima
  })

  const label = (id: string) => { const c = m.cats.find(x => x.id === id)!; const p = c.parentId && m.cats.find(x => x.id === c.parentId); return p ? `${p.name} › ${c.name}` : c.name }
  // parcela e assinatura são custo fixo no plano, mas a compra pode ser de uma categoria variável (Compras, Lazer)
  const deCompra = (it: PlanItem) => it.line?.installmentTotal != null || it.key.startsWith('sub:')
  const options = (bloco: PlanBloco) => (it: PlanItem): Option[] => [
    // a linha automática que já tem categoria só troca: o ajuste vazio volta para a dela
    ...(it.categoryId && !it.key.startsWith('manual:') ? [] : [{ value: '', label: 'Sem categoria' }]),
    ...m.cats.filter(c => bloco === 'entrada' || m.kinds.get(c.id) === bloco || (deCompra(it) && m.kinds.get(c.id) === 'variavel') || c.id === it.categoryId)
      .map(c => ({ value: c.id, label: label(c.id) })).sort((a, b) => a.label.localeCompare(b.label)),
  ]
  const blocoProps = { editing: editing && editable, monthLabel: lower(month), busy, onChange: change, onRemove: remove, onMove: move }

  // linha de cada bloco: status, nota, barra e compras
  const entradaView = (it: PlanItem): ItemView => {
    const ok = m.recebidos.some(t => Math.abs(t.amountCents - it.amountCents) <= it.amountCents * 0.1)
    return { note: it.line?.sourceId ? 'fonte de renda' : undefined, status: ok ? <StatusBadge tone="ok">Recebido</StatusBadge> : <StatusBadge tone="muted">{past ? 'Não apareceu' : 'A receber'}</StatusBadge> }
  }
  const fixoView = (it: PlanItem): ItemView => {
    const t = m.paid(it), l = it.line
    const parcela = l?.installmentTotal != null && l.installmentCurrent != null
      ? `${l.installmentCurrent} de ${l.installmentTotal} · ${l.installmentCurrent >= l.installmentTotal ? 'última' : `acaba em ${lower(addMonths(month, l.installmentTotal - l.installmentCurrent))}`}` : undefined
    const norms = normsOfKey(gastos.purchases, l?.sourceKey ?? null)
    return {
      onRename: norms.length ? () => setRenaming({ norms, original: displayName(l!.name), alias: m.aliasOf(it) ?? '' }) : undefined,
      note: parcela ?? (l?.sourceKey?.startsWith('sub:') ? 'assinatura' : undefined),
      status: t ? <StatusBadge tone="ok">Pago {brDay(t.date)}</StatusBadge> : naFatura(it) ? <StatusBadge tone="ok">Na fatura</StatusBadge> : <StatusBadge tone={past ? 'warn' : 'muted'}>{past ? 'Não apareceu' : 'A pagar'}</StatusBadge>,
    }
  }
  const varView = (it: PlanItem): ItemView => {
    const r = it.key.startsWith('var:') ? m.varRows.get(it.categoryId) : undefined
    if (!r && it.key.startsWith('var:')) return { value: <span className="font-mono text-muted-foreground">0 / {editCents(it.amountCents)}</span>, progress: { real: 0, plan: it.amountCents } }
    if (!r) return { note: 'gasto à mão' }
    const over = r.realCents > it.amountCents
    return {
      value: <span className="font-mono whitespace-nowrap"><Money cents={r.realCents} sign="−" tone="destructive" /> <span className="text-muted-foreground">/ {editCents(it.amountCents)}</span></span>,
      progress: { real: r.realCents, plan: it.amountCents }, body: <Compras txns={r.txns} />,
      status: over && it.amountCents > 0 ? <StatusBadge tone="warn">passou</StatusBadge> : undefined,
    }
  }
  const guardView = (it: PlanItem): ItemView => {
    const id = it.categoryId, s = id ? m.gStats.get(id) : undefined, target = id ? plano.targets[id] : undefined
    const paused = isPaused(it)
    const left = target && s && it.amountCents > 0 && s.totalCents < target ? Math.ceil((target - s.totalCents) / it.amountCents) : null
    const note = paused ? `pausado desde ${lower(it.since!)}` : [it.amountCents > 0 && `meta de ${editCents(it.amountCents)} por mês`, target && s ? `${editCents(Math.max(0, s.totalCents))} de ${editCents(target)}` : null, left && `faltam ${plural(left, 'mês', 'meses')}`].filter(Boolean).join(' · ')
    const txnsOf = id ? txns.filter(t => t.date.slice(0, 7) === month && cat(t)?.id === id).sort((a, b) => b.date.localeCompare(a.date)) : []
    return {
      note,
      status: paused ? <StatusBadge tone="muted">Pausado</StatusBadge> : s && it.amountCents > 0 && s.monthCents >= it.amountCents ? <StatusBadge tone="ok">Meta batida</StatusBadge> : undefined,
      value: s ? <span className="font-mono whitespace-nowrap"><Money cents={s.monthCents} sign="−" tone="sav" /> <span className="text-muted-foreground">/ {editCents(it.amountCents)}</span></span> : undefined,
      progress: target && s ? { real: Math.max(0, s.totalCents), plan: target } : !paused && it.amountCents > 0 && s ? { real: s.monthCents, plan: it.amountCents } : undefined,
      body: id ? <Compras txns={txnsOf} /> : undefined,
      editExtra: id && (
        <div className="mt-2 flex flex-wrap items-center gap-3 pl-1 text-xs text-muted-foreground">
          <Label className="flex items-center gap-2 text-xs font-normal">Juntar no total
            <Input key={`${id}|${target}`} aria-label="Juntar no total" inputMode="decimal" className="h-7 w-28 text-right font-mono text-xs" defaultValue={target ? editCents(target) : ''} placeholder="sem meta"
              onBlur={e => { const v = e.target.value.trim(); try { const c = v ? parseMoney(v, 'Total') : null; if (c !== (target ?? null)) void run('Não foi possível salvar o objetivo', () => api.orcamentoRepo.saveTarget(id, c)) } catch (err) { setError(errText(err)) } }} />
          </Label>
          <Label className="flex items-center gap-2 text-xs font-normal"><Switch checked={paused} disabled={busy} onCheckedChange={on => pausar(it, on)} />Pausado</Label>
        </div>
      ),
    }
  }

  const g = (items: PlanItem[]) => groupItems(items, m.cats)
  const nParcelas = m.fixos.filter(i => i.line?.installmentTotal != null).length
  const fora = m.real.fixas.filter(r => r.realCents > 0)
  const darfs = derived.darfs.rows.filter(r => r.status === 'a_vencer' || r.status === 'em_aberto')
  const pend = darfs.length + (m.semCat.length ? 1 : 0)

  return (
    <div className="flex flex-col gap-4">
      {renaming && <ApelidoDialog alvo={renaming} onClose={() => setRenaming(null)} />}
      <PageHeader title="Início"
        subtitle={<>{monthName(month)} {month.slice(0, 4)}{restam !== null && ` · faltam ${plural(restam, 'dia', 'dias')}`} · plano automático de <Money cents={planoTotal} /></>}
        actions={<>
          <MonthNav month={month} onChange={mm => { setEditing(false); setMonth(mm) }} disabled={busy} />
          {editable ? <Button size="sm" variant={editing ? 'default' : 'outline'} onClick={() => setEditing(!editing)}>{editing ? 'Concluir' : 'Editar plano'}</Button>
            : <Badge variant="outline" className="gap-1 text-muted-foreground"><Lock className="size-3" />mês fechado</Badge>}
        </>} className="mb-0" />

      {error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"><AlertCircle className="size-4" />{error}</div>}

      {editing && editable && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs">
          <span className="min-w-0 flex-1">Editando o plano de {lower(month)}. As mudanças salvam sozinhas e valem <b>de {lower(month)} em diante</b>; pra mudar só este mês, marque "só {lower(month)}" na linha.</span>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={busy || !plano.overrides.length}><Undo2 />Voltar ao automático</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Voltar ao automático?</AlertDialogTitle>
                <AlertDialogDescription>Os seus ajustes deixam de valer de {lower(month)} em diante e o plano volta a se montar sozinho. Os meses passados ficam como estão.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={voltar}>Voltar ao automático</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <Card className="h-full min-w-0 gap-0 p-4 lg:col-span-2">
          <div className="text-xs text-muted-foreground">{titulo}</div>
          <div className="mt-1 text-3xl leading-tight font-semibold tracking-tight"><Money cents={sobra} sign={sobra >= 0 ? '+' : '−'} tone={sobra >= 0 ? 'pos' : 'destructive'} /></div>
          <div className="mt-2 flex flex-col gap-1 text-xs">
            {parcelas.map(({ nome, cents, nota }) => (
              <div key={nome} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-muted-foreground">{nome}{nota}</span>
                <Money cents={Math.abs(cents)} sign={cents > 0 ? '+' : cents < 0 ? '−' : undefined} />
              </div>
            ))}
          </div>
          <div className="relative mt-4">
            <Bar real={gastou} plan={previsto} />
            {!past && progress > 0 && <span aria-hidden className="absolute -top-1 h-3.5 w-0.5 rounded bg-foreground" style={{ left: `${progress * 100}%` }} />}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Gastou <Money cents={gastou} className="text-foreground" /> de <Money cents={previsto} />{!past && progress > 0 && ' · o traço é onde você deveria estar hoje'}</p>
        </Card>
        <SaldoContas data={gastos.data} onGerenciar={() => onOpenSettings('contas')} />
      </div>

      <div className="grid auto-rows-fr grid-cols-2 items-stretch gap-4 lg:grid-cols-4">
        <KpiCard label="Entrou" about="entrada" icon={<ArrowDownLeft />} value={<Money cents={m.real$.ent} />} sub={m.entradas.length ? <>de <Money cents={m.plan$.ent} /> previsto</> : plural(m.recebidos.length, 'entrada', 'entradas')} />
        <KpiCard label="Custos fixos" about="contas" icon={<Receipt />} value={<Money cents={m.real$.fix} />} sub={<>de <Money cents={m.plan$.fix} /> · {past ? plural(aPagar.length, 'não apareceu', 'não apareceram') : `${aPagar.length} a pagar`}</>} />
        <KpiCard label="Custos variáveis" about="gastos" icon={<ShoppingCart />} value={<Money cents={m.real$.var} />} progress={m.plan$.var ? (m.real$.var / m.plan$.var) * 100 : undefined}
          sub={m.plan$.var ? <>{Math.round((m.real$.var / m.plan$.var) * 100)}% de <Money cents={m.plan$.var} /></> : 'sem limite'} />
        <KpiCard label="Guardado" about="guardado" icon={<PiggyBank />} value={<Money cents={m.real$.guard} />} progress={m.plan$.guard ? (m.real$.guard / m.plan$.guard) * 100 : undefined}
          sub={m.plan$.guard ? <>meta de <Money cents={m.plan$.guard} />{m.real$.guard >= m.plan$.guard && ' batida'}</> : 'sem meta'} />
      </div>

      {pend > 0 && (
        <Card className="gap-0 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">Precisa de você <Badge variant="secondary">{pend}</Badge></div>
          {darfs.map(d => (
            <div key={d.month} className="flex flex-wrap items-center gap-3 border-t py-2 first:border-t-0">
              <StatusBadge tone="warn">{d.status === 'em_aberto' ? 'Vencido' : d.dueDate ? `Vence ${brDay(d.dueDate)}` : 'A vencer'}</StatusBadge>
              <span className="min-w-0 flex-1 text-sm">DARF de {lower(d.month)} <span className="text-xs text-muted-foreground">· <Money cents={d.darfCents} /> · código 6015</span></span>
              {onOpenImposto && <Button size="sm" variant="outline" onClick={onOpenImposto}>Ver DARF</Button>}
            </div>
          ))}
          {m.semCat.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-t py-2 first:border-t-0">
              <StatusBadge tone="warn">Sem categoria</StatusBadge>
              <span className="min-w-0 flex-1 text-sm">{plural(m.semCat.length, 'compra', 'compras')} <span className="text-xs text-muted-foreground">· <Money cents={-m.semCat.reduce((s, t) => s + t.amountCents, 0)} /> fora das suas metas</span></span>
              <Button size="sm" variant="outline" onClick={() => { gastos.setMonth(month); gastos.setFilter({ ...NO_FILTER, categoryId: 'sem' }); onOpenLancamentos() }}>Categorizar</Button>
            </div>
          )}
        </Card>
      )}

      <div>
        <div className="mb-2 flex items-baseline gap-2"><h2 className="text-sm font-semibold">Plano do mês</h2><span className="text-xs text-muted-foreground">abra um bloco ou categoria pra ver o detalhe</span></div>
        <div className="flex flex-col gap-2.5">
          <PlanoBloco {...blocoProps} title="Entradas" tone="pos" sign="+" groups={g(m.entradas).map(x => (x.id === SEM ? { ...x, name: 'Renda', subs: x.subs.map(y => ({ ...y, name: 'Renda' })) } : x))} totalCents={renda} view={entradaView} categoryOptions={options('entrada')}
            sub={m.entradas.length ? <>{plural(m.entradas.length, 'prevista', 'previstas')} · recebeu <Money cents={m.real$.ent} /></> : plural(m.recebidos.length, 'recebida', 'recebidas')} onAdd={() => add('entrada', 'Nova entrada')} addLabel="Adicionar entrada"
            extra={m.recebidos.length > 0 && <div className="border-t py-2 first:border-t-0"><div className="py-1 text-sm font-medium">Já entrou</div><Compras txns={m.recebidos} nome={['entrada', 'entradas']} /></div>} />
          <PlanoBloco {...blocoProps} title="Custos fixos" tone="destructive" sign="−" groups={g(m.fixos)} totalCents={m.plan$.fix} view={fixoView} categoryOptions={options('fixo')}
            sub={[plural(m.fixos.length - nParcelas, 'conta', 'contas'), nParcelas && plural(nParcelas, 'parcela', 'parcelas'), fora.length && `${fora.length} fora do plano`].filter(Boolean).join(' · ')}
            onAdd={() => add('fixo', 'Novo custo fixo')} addLabel="Adicionar custo fixo"
            groupAction={gr => gr.id === PARCELAS && month === monthOf(today) && abertas.length > 0 &&
              <QuitarParcelas open={abertas} nameOf={p => gastos.alias(p.name) ?? displayName(p.name)} today={today} busy={busy} onConfirm={() => quitar(abertas, today)} />}
            footer={quitadas.length > 0 && editable && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-2xs text-muted-foreground">
                <span className="min-w-0 flex-1">Você quitou {plural(quitadas.length, 'compra parcelada', 'compras parceladas')} em {brDay(quitadas.map(p => p.paidOff!).sort().at(-1)!)} e o banco ainda não mostrou. Elas já estão fora do plano.</span>
                <Button size="xs" variant="outline" disabled={busy} onClick={() => quitar(quitadas, null)}>Desfazer</Button>
              </div>
            )}
            extra={fora.length > 0 && (
              <div className="border-t py-2">
                <div className="py-1 text-sm font-medium">Fora do plano</div>
                {fora.map(r => (
                  <div key={r.categoryId ?? 'sem'} className="flex flex-wrap items-center gap-2 py-1.5">
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm">{m.nameOf(r.categoryId)}</span><span className="block text-2xs text-muted-foreground">apareceu no extrato · {plural(r.txns.length, 'lançamento', 'lançamentos')}</span></span>
                    {editable && <Button size="xs" variant="outline" disabled={busy} onClick={() => void run('Não foi possível pôr no plano', () => api.orcamentoRepo.saveOverride({ key: `manual:${crypto.randomUUID()}`, fromMonth: month, onlyMonth: false, removed: false, amountCents: r.realCents, name: m.nameOf(r.categoryId), categoryId: r.categoryId, bloco: 'fixo' }))}>Pôr no plano</Button>}
                    <Money cents={r.realCents} sign="−" tone="destructive" className="text-sm" />
                  </div>
                ))}
              </div>
            )} />
          <PlanoBloco {...blocoProps} title="Custos variáveis" tone="destructive" sign="−" groups={g(m.variaveis)} totalCents={m.plan$.var} view={varView} categoryOptions={options('variavel')}
            sub={<>limite de <Money cents={m.plan$.var} /> · gastou <Money cents={m.real$.var} /></>} onAdd={() => add('variavel', 'Novo limite')} addLabel="Adicionar gasto variável" />
          <PlanoBloco {...blocoProps} title="Guardado" tone="sav" sign="−" groups={g(m.guardado)} totalCents={m.plan$.guard} view={guardView} categoryOptions={options('guardado')}
            sub={<>{plural(m.guardado.length, 'objetivo', 'objetivos')} · guardou <Money cents={m.real$.guard} /></>} onAdd={() => add('guardado', 'Novo objetivo')} addLabel="Nova categoria ou objetivo"
            footer={<p className="mt-2 text-2xs text-muted-foreground">Transferência pra uma conta sua (corretora, caixinha) só entra aqui depois que você a categoriza numa categoria de guardado.</p>} />
          {!simples && <Potes linhas={m.linhas} cats={m.cats} kinds={m.kinds} potes={plano.potes} rendaCents={renda} busy={busy}
            onSave={p => void run('Não foi possível salvar os potes', () => api.orcamentoRepo.savePotes(p))} />}
        </div>
      </div>

      <p className="rounded-lg border border-dashed px-3 py-2 text-2xs text-muted-foreground">
        <b className="text-foreground">Esse plano se monta sozinho:</b> custos fixos que se repetem, parcelas, fontes de renda, assinaturas detectadas e a média de 3 meses de cada categoria. {editable
          ? <>O que você muda vale de {lower(month)} em diante; pra mudar só este mês, use "só {lower(month)}" na linha.</>
          : <>{monthName(month)} já passou: o plano dele fica como estava.</>}
      </p>
    </div>
  )
}
