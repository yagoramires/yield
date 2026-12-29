import { Search, X } from 'lucide-react'
import { useState } from 'react'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Txn } from '../domain/records'
import { monthTotals, normalizeDescription, NO_FILTER } from '../domain/gastos'
import { companyCreditHints } from '../domain/transferencias'
import { formatBRL } from '../domain/money'
import { useData } from '../state/DataProvider'
import { cleanDescription, txnName, filterTxns, groupByDay, inboxItems, pairedTxn, ruleFor, shortAccountLabel, suggestRulePattern } from './lancamentos/build'
import { CategoryPicker } from './lancamentos/CategoryPicker'
import { CategoryPill, useCats } from './lancamentos/cats'
import { GastosHeader, GastosVazio } from './lancamentos/GastosHeader'
import { Inbox } from './lancamentos/Inbox'
import { Select, type Option } from '../ui/Select'
import { EditedBy } from '../ui/EditedBy'
import type { SectionId } from './configuracoes/secoes'
import { brDay, errText, plural } from '../domain/text'
import { useViewMode } from '../ui/mode'

const HINT_KEY = 'yield.dicaEmpresaDispensada'
type Kind = 'tudo' | 'saidas' | 'entradas'

export function Lancamentos({ onOpenSettings }: { onOpenSettings(at?: SectionId): void }) {
  const { api, reload, gastos } = useData()
  const { data, categorize: cat, alias, transfers, prepaid, month, filter, setFilter } = gastos
  const { byId, spendCat, kindOf, label } = useCats()
  const simples = useViewMode() === 'simples'
  const [kind, setKind] = useState<Kind>('tudo')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hintOff, setHintOff] = useState(() => { try { return localStorage.getItem(HINT_KEY) === '1' } catch { return false } })
  if (!data.txns.length) return <><GastosHeader title="Lançamentos" /><GastosVazio onOpenSettings={onOpenSettings} /></>

  const accounts = new Map(data.accounts.map(a => [a.id, a]))
  const confirmed = (t: Txn) => data.overrides[t.fingerprint] ?? ruleFor(t, data.rules, data.overrides)?.categoryId ?? null
  // par entre duas contas do app é só dinheiro mudando de conta: não pede categoria (Pix pra conta fora do app, ex. Nomad, ainda pede)
  const inbox = inboxItems(data.txns, month, cat, t => confirmed(t) === null && !transfers.has(t.id), confirmed, id => !!byId.get(id)?.countsAsSpending)
  const inMonth = data.txns.filter(t => t.date.slice(0, 7) === month)
  const saved = inMonth.reduce((s, t) => { const c = cat(t); return s + (t.amountCents < 0 && c && kindOf(c) === 'guardado' ? -t.amountCents : 0) }, 0)
  const totals = monthTotals(data.txns, spendCat, month)
  const list = filterTxns(data.txns, data.accounts, cat, month, filter, alias).filter(t => kind === 'tudo' || (kind === 'saidas') === (t.amountCents < 0))
  const filtrado = kind !== 'tudo' || filter.account !== 'todas' || filter.categoryId !== null || filter.search.trim() !== ''
  const soma = (lado: 1 | -1) => list.reduce((s, t) => s + (Math.sign(t.amountCents) === lado ? t.amountCents : 0), 0)
  const ordem = (a: Option, b: Option) => a.label.localeCompare(b.label)
  const contas: Option[] = [{ value: 'todas', label: 'Todas as contas' }, { value: 'conta', label: 'Só contas' }, { value: 'cartao', label: 'Só cartões' },
    ...data.accounts.map(a => ({ value: a.id, label: shortAccountLabel(a) })).sort(ordem)]
  // só as categorias que aparecem no mês (com a de cima de cada sub), e a escolhida, para ela não sumir ao trocar de mês
  const usadas = new Set(inMonth.flatMap(t => { const c = cat(t); return c ? [c.id, byId.get(c.id)?.parentId ?? c.id] : [] }))
  if (filter.categoryId && filter.categoryId !== 'sem') usadas.add(filter.categoryId)
  const categorias: Option[] = [{ value: '', label: 'Todas as categorias' }, { value: 'sem', label: 'Gastos sem categoria' },
    ...[...usadas].map(id => ({ value: id, label: label(byId.get(id) ?? null) })).sort(ordem)]
  // sem "sua empresa" configurada, o que a PJ paga cai em Transferência (o nome dela costuma conter o do titular)
  const pjCredits = hintOff ? [] : companyCreditHints(data.txns, data.accounts, cat, data.companyNames)
  const dismissHint = () => { try { localStorage.setItem(HINT_KEY, '1') } catch { /* sem storage: vale só nesta tela */ } setHintOff(true) }

  // "sempre" grava a regra no lugar da escolha manual (e apaga uma antiga), para a compra seguir a regra.
  const limpar = () => { setKind('tudo'); setFilter(NO_FILTER) }
  const pick = async (t: Txn, categoryId: string, always: boolean) => {
    setBusy(true)
    try {
      if (always) {
        await api.gastosRepo.saveRule(suggestRulePattern(t.description), categoryId)
        await api.gastosRepo.setOverride(t.fingerprint, null)
      } else {
        await api.gastosRepo.setOverride(t.fingerprint, categoryId)
        // com escolha à mão o par entre contas se desfaz: o outro lado fica Transferência para não virar entrada
        const other = pairedTxn(t, data.txns, transfers)
        if (other && !data.overrides[other.fingerprint]) await api.gastosRepo.setOverride(other.fingerprint, 'transferencia')
      }
      await reload()
      setError(null)
    } catch (e) { setError(`Não foi possível salvar a categoria: ${errText(e)}`) }
    setBusy(false)
  }

  /** `dia`: o saldo do dia (entradas menos gastos), só na primeira linha dele */
  const row = (t: Txn, dia: number) => {
    const c = cat(t)
    const off = c !== null && !c.countsAsSpending && c.id !== 'receita' // fatura, transferência, investimento
    const { via } = cleanDescription(t.description), name = alias(t.description) ?? txnName(t.description)
    const conta = shortAccountLabel(accounts.get(t.accountId))
    const detalhe = simples ? '' : [via, t.installment && `parcela ${t.installment}${prepaid.has(t.id) ? ' antecipada' : ''}`, t.pending && 'pendente', off && 'não conta como gasto'].filter(Boolean).join(' · ')
    const pattern = suggestRulePattern(t.description)
    const categoria = (
      <CategoryPicker current={c?.id ?? null} pattern={pattern} disabled={busy} onPick={(id, always) => void pick(t, id, always)}
        reach={pattern ? data.txns.filter(o => o.id !== t.id && !data.overrides[o.fingerprint] && normalizeDescription(o.description).includes(pattern)).length : 0}
        trigger={<Button variant="ghost" size="sm" className="h-auto max-w-full p-0 hover:bg-transparent dark:hover:bg-transparent" aria-label={`Categoria de ${name}: ${label(c ? byId.get(c.id) ?? c : null)}. Trocar`}>
          <CategoryPill category={c ? byId.get(c.id) ?? c : null} byId={byId} className="hover:opacity-80" />
        </Button>} />
    )
    return (
      <TableRow key={t.id}>
        <TableCell className="w-px text-muted-foreground sm:pr-6">
          <span title={new Date(`${t.date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' })}>{brDay(t.date)}</span>
          {dia !== 0 && <span className="block text-2xs" title="Saldo do dia: entradas menos gastos"><Money cents={dia} plain sign={dia < 0 ? '−' : '+'} /></span>}
        </TableCell>
        <TableCell className="w-full max-w-0">
          <div className="truncate font-semibold" title={t.description}>{name}</div>
          <div className="truncate text-xs text-muted-foreground"><span className="lg:hidden">{conta}{detalhe && ' · '}</span>{detalhe} <EditedBy updatedBy={t.updatedBy} /></div>
          <div className="mt-1 sm:hidden">{categoria}</div>
        </TableCell>
        <TableCell className="max-w-56 max-sm:hidden">{categoria}</TableCell>
        <TableCell className="text-muted-foreground max-lg:hidden">{conta}</TableCell>
        <TableCell className="text-right font-semibold"><Money cents={t.amountCents} plain sign={t.amountCents < 0 ? '−' : '+'} tone={t.amountCents > 0 ? 'pos' : undefined} /></TableCell>
      </TableRow>
    )
  }

  return (
    <>
      <GastosHeader title="Lançamentos" subtitle={<>{plural(inMonth.length, 'lançamento', 'lançamentos')}. Você gastou {formatBRL(totals.spentCents)}{saved > 0 && <>, guardou {formatBRL(saved)}</>} e entraram {formatBRL(totals.incomeCents)}.</>} />
      {error && <div role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-xs">{error}</div>}
      {!simples && pjCredits.length > 0 && (
        <div className="rounded-2xl bg-muted/60 px-4 py-3 text-xs text-muted-foreground">
          {pjCredits.length === 1 ? '1 Pix/TED recebido de empresa está' : `${pjCredits.length} Pix/TED recebidos de empresa estão`} como Transferência (por exemplo, "{cleanDescription(pjCredits[0].description).name}").
          {' '}Se for a sua empresa, informe o nome ou o CNPJ dela em Configurações › Contas conectadas para contar como Receita.
          {' '}<Button variant="link" size="xs" className="h-auto p-0" onClick={() => onOpenSettings('contas')}>Abrir Configurações</Button> · <Button variant="link" size="xs" className="h-auto p-0 text-muted-foreground" onClick={dismissHint}>dispensar</Button>
        </div>
      )}

      <Inbox items={inbox} alias={alias} byId={byId} label={label} accounts={accounts} busy={busy} onPick={(t, id, always) => void pick(t, id, always)} />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-48 flex-1 max-sm:basis-full">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input placeholder="Buscar" aria-label="Buscar descrição" value={filter.search} onChange={e => setFilter({ ...filter, search: e.target.value })} className="pl-9.5" />
        </div>
        <Tabs value={kind} onValueChange={v => setKind(v as Kind)}>
          <TabsList aria-label="Tipo de lançamento"><TabsTrigger value="tudo" className="px-3">Tudo</TabsTrigger><TabsTrigger value="saidas" className="px-3">Saídas</TabsTrigger><TabsTrigger value="entradas" className="px-3">Entradas</TabsTrigger></TabsList>
        </Tabs>
        <Select ariaLabel="Conta" value={filter.account} options={contas} onChange={account => setFilter({ ...filter, account })} />
        <Select ariaLabel="Categoria" value={filter.categoryId ?? ''} options={categorias} onChange={v => setFilter({ ...filter, categoryId: v || null })} />
      </div>
      {filtrado && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{list.length} de {plural(inMonth.length, 'lançamento', 'lançamentos')}</span>
          {soma(-1) !== 0 && <span>saiu <Money cents={soma(-1)} sign="−" className="text-foreground" /></span>}
          {soma(1) !== 0 && <span>entrou <Money cents={soma(1)} sign="+" tone="pos" /></span>}
          <Button variant="ghost" size="xs" onClick={limpar}><X aria-hidden />Limpar filtros</Button>
        </div>
      )}

      {list.length === 0 ? <Card className="items-center gap-3 py-10 text-center"><div><p className="font-semibold">{filtrado ? 'Nenhum lançamento com esse filtro' : 'Nenhum lançamento neste mês'}</p>
        {filtrado && <p className="mt-1 text-sm text-muted-foreground">Tente outra palavra ou volte para Tudo.</p>}</div>
        {filtrado && <Button variant="outline" onClick={limpar}>Limpar filtros</Button>}</Card> : (
        <Card className="p-2.5 max-sm:px-1.5 sm:p-3">
          <Table>
            <TableHeader><TableRow>
              <TableHead>Dia</TableHead><TableHead>Descrição</TableHead><TableHead className="max-sm:hidden">Categoria</TableHead><TableHead className="max-lg:hidden">Conta</TableHead><TableHead className="text-right">Valor</TableHead>
            </TableRow></TableHeader>
            <TableBody>{groupByDay(list, spendCat).flatMap(g => g.txns.map((t, i) => row(t, i === 0 && g.txns.length > 1 ? g.totalCents : 0)))}</TableBody>
          </Table>
        </Card>
      )}
    </>
  )
}
