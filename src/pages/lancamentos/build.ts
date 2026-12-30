import type { Account, Category, CategoryRule, Txn } from '../../domain/records'
import { fold, normalizeDescription, shortName, type TxnFilter } from '../../domain/gastos'
import type { PlanCategory } from '../../domain/categoriaPlano'
import { addMonths, monthOf } from '../../domain/money'
import type { Cents, ISODate, Month } from '../../domain/types'
import { lastCategoryFor, suggestTransferCategory } from '../../domain/suggestTransferCategory'

type Cat = (t: Txn) => Category | null

// Mesmo critério de monthTotals: sem categoria conta como gasto; entrada é o que conta como gasto ou é receita.
const isSpending = (t: Txn, c: Category | null) => t.amountCents < 0 && (c === null || c.countsAsSpending)
const counts = (t: Txn, c: Category | null) => c === null || c.countsAsSpending || (t.amountCents > 0 && c.id === 'receita')

export const daysInMonth = (m: Month) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()

export function filterTxns(txns: Txn[], accounts: Account[], cat: Cat, month: Month, f: TxnFilter, alias: (description: string) => string | undefined = () => undefined): Txn[] {
  const kind = new Map(accounts.map(a => [a.id, a.kind]))
  const q = normalizeDescription(f.search)
  const raw = f.search.trim().toLowerCase() // "123" ou "pg" normalizam para vazio: aí a busca é literal
  return txns.filter(t => {
    if (monthOf(t.date) !== month) return false
    if (f.account !== 'todas' && t.accountId !== f.account && kind.get(t.accountId) !== f.account) return false
    // "sem" é só gasto sem categoria, o mesmo que soma a barra "Sem categoria" do Resumo
    if (f.categoryId === 'sem' && !(cat(t) === null && t.amountCents < 0)) return false
    // a categoria de cima traz também as subs dela
    if (f.categoryId !== null && f.categoryId !== 'sem') { const c = cat(t) as PlanCategory | null; if (c?.id !== f.categoryId && c?.parentId !== f.categoryId) return false }
    if (q && normalizeDescription(t.description).includes(q)) return true
    if (raw && alias(t.description)?.toLowerCase().includes(raw)) return true
    return !raw || (!q && t.description.toLowerCase().includes(raw))
  })
}

// `cat` é opcional para manter a assinatura do plano; sem ele tudo conta no total do dia.
export function groupByDay(txns: Txn[], cat: Cat = () => null): { date: ISODate; totalCents: Cents; txns: Txn[] }[] {
  const by = new Map<ISODate, Txn[]>()
  for (const t of txns) by.set(t.date, [...(by.get(t.date) ?? []), t])
  return [...by.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, ts]) => ({ date, txns: ts, totalCents: ts.reduce((s, t) => s + (counts(t, cat(t)) ? t.amountCents : 0), 0) }))
}

export const suggestRulePattern = (description: string): string => normalizeDescription(description)

const tail4 = (a: Account) => a.number?.replace(/\D/g, '').slice(-4) || null
const label = (a: Account) => `"${a.name}${tail4(a) ? ` ···${tail4(a)}` : ''}" (${a.source === 'pluggy' ? 'Pluggy' : 'extrato'})`

/** Contas que parecem a mesma: mesmo tipo e final de número em origens diferentes, ou (sem número) metade das linhas iguais às de outra. */
export function duplicateAccountWarning(accounts: Account[], txns: Txn[]): string[] {
  const rowKeys = new Map<string, Set<string>>()
  for (const t of txns) {
    const set = rowKeys.get(t.accountId) ?? new Set<string>()
    set.add(`${t.date}|${t.amountCents}|${normalizeDescription(t.description)}`)
    rowKeys.set(t.accountId, set)
  }
  const overlaps = (a: Account, b: Account) => {
    const mine = [...(rowKeys.get(a.id) ?? [])], theirs = rowKeys.get(b.id)
    return !!theirs && mine.length > 0 && mine.filter(k => theirs.has(k)).length * 2 >= mine.length
  }
  const out: string[] = []
  accounts.forEach((a, i) => accounts.slice(i + 1).forEach(b => {
    const sameNumber = a.source !== b.source && a.kind === b.kind && !!tail4(a) && tail4(a) === tail4(b)
    const sameRows = (a.number === null && overlaps(a, b)) || (b.number === null && overlaps(b, a))
    if (sameNumber || sameRows) out.push(`${label(a)} e ${label(b)} podem ser a mesma conta, contada em dobro`)
  }))
  return out
}

export function cumulativeByDay(txns: Txn[], cat: Cat, month: Month): Cents[] {
  const daily = new Array<Cents>(daysInMonth(month)).fill(0)
  for (const t of txns) if (monthOf(t.date) === month && isSpending(t, cat(t))) daily[Number(t.date.slice(8, 10)) - 1] -= t.amountCents
  let acc = 0
  return daily.map(v => (acc += v))
}

export function spentByMonth(txns: Txn[], cat: Cat, lastMonth: Month, n: number): { month: Month; cents: Cents }[] {
  const out = Array.from({ length: n }, (_, i) => ({ month: addMonths(lastMonth, i - n + 1), cents: 0 }))
  const idx = new Map(out.map((o, i) => [o.month, i]))
  for (const t of txns) {
    const i = idx.get(monthOf(t.date))
    if (i !== undefined && isSpending(t, cat(t))) out[i].cents -= t.amountCents
  }
  return out
}

export function topSpending(txns: Txn[], cat: Cat, month: Month, n: number): Txn[] {
  return txns.filter(t => monthOf(t.date) === month && isSpending(t, cat(t))).sort((a, b) => a.amountCents - b.amountCents).slice(0, n)
}

/** `day`: até que dia comparou (hoje no mês corrente, o último dia num mês passado). */
export function comparePreviousMonth(txns: Txn[], cat: Cat, month: Month, today: ISODate): { currentCents: Cents; previousSameDayCents: Cents; day: number } {
  const day = month === monthOf(today) ? Number(today.slice(8, 10)) : daysInMonth(month)
  const prev = cumulativeByDay(txns, cat, addMonths(month, -1))
  return { currentCents: cumulativeByDay(txns, cat, month)[day - 1], previousSameDayCents: prev[Math.min(day, prev.length) - 1], day }
}

/** A regra que categorizou o lançamento, espelhando a ordem de `categorize` (escolha manual vence). */
export function ruleFor(t: Txn, rules: CategoryRule[], overrides: Record<string, string>): CategoryRule | null {
  if (overrides[t.fingerprint]) return null
  const desc = normalizeDescription(t.description)
  return rules.filter(r => r.pattern && desc.includes(r.pattern.toLowerCase())).sort((a, b) => b.pattern.length - a.pattern.length)[0] ?? null
}

// Prefixos que os bancos põem antes do "|" ("Transferência enviada pelo Pix|LOJA"); um prefixo novo aparece como veio.
const VIA: Record<string, string> = {
  'transferencia enviada pelo pix': 'Pix enviado', 'transferencia recebida': 'Transferência recebida', 'transferencia enviada': 'Transferência enviada',
  'compra no debito': 'Débito', 'compra no debito via nupay': 'Débito via NuPay', 'pagamento efetuado': 'Pagamento',
  'estorno - transferencia enviada pelo pix': 'Estorno de Pix', 'reembolso recebido pelo pix': 'Reembolso por Pix',
}
const COMPANY_SUFFIX = /[\s,.-]+(ltda|s\.? ?\/?a|me|mei|eireli|epp)\.?$/i
const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

function tidyName(raw: string): string {
  let n = raw.trim()
  const card = /^(\S{1,12}) ?\* ?(.+)$/.exec(n) // descritor de cartão: "XY*TAXIRAPIDO", "LOJA*LOJA", "Loja *Filial"
  if (card) {
    const [, pre, rest] = card
    n = pre.length <= 3 || fold(rest).startsWith(fold(pre)) ? rest : `${pre} ${rest}`
  }
  n = n.replace(COMPANY_SUFFIX, '').trim() || n
  if (/\p{Lu}/u.test(n) && !/\p{Ll}/u.test(n)) n = n.toLowerCase().split(/\s+/).map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
  return n
}

/** Nome para mostrar ("Padaria Sol") e o tipo de operação ("Pix enviado"); a busca e as regras continuam no texto original. */
export function cleanDescription(description: string): { name: string; via: string | null } {
  const bar = description.indexOf('|')
  const head = bar < 0 ? description : description.slice(0, bar)
  const rest = bar < 0 ? '' : description.slice(bar + 1)
  if (!rest.trim()) return { name: tidyName(head) || description, via: null }
  return { name: tidyName(rest) || rest.trim(), via: VIA[fold(head)] ?? head.trim() }
}

/** Nome da linha: o do cleanDescription; com " - " (Pix com CNPJ, agência…) fica a parte com cara de nome ("Pix para Nomad Pagamentos"). */
export const txnName = (description: string): string => { const n = cleanDescription(description).name; return / - /.test(n) ? shortName(description) : n }

/** "Banco Laranja ···1234", "Cartão Banco Laranja": o nome da conta só fica se for curto e citar o banco. */
export function shortAccountLabel(a: Account | undefined): string {
  if (!a) return '—'
  const bank = a.institution.trim()
  let n = !bank || (a.name.length <= 24 && fold(a.name).includes(fold(bank.split(/\s+/)[0]))) ? a.name : bank
  if (a.kind === 'cartao' && !/cart[aã]o/i.test(n)) n = `Cartão ${n}`
  return tail4(a) ? `${n} ···${tail4(a)}` : n
}

/** Sem os lançamentos de `month` depois do dia `day`: para comparar o mês atual (pela metade) com o anterior até o mesmo dia. */
export const cutToDay = (txns: Txn[], month: Month, day: number): Txn[] => txns.filter(t => monthOf(t.date) !== month || Number(t.date.slice(8, 10)) <= day)

// transferência para conta sua: Transferência (par entre contas, Pix com o seu nome) ou Investimento (caixinha, aplicação)
const OWN_ACCOUNT = new Set(['transferencia', 'investimento'])

export interface InboxItem { txn: Txn; transfer: boolean; lastId: string | null; suggestions: { categoryId: string; last: boolean }[] }

/**
 * Caixa "Pra categorizar" do mês: saídas sem categoria e transferências para conta sua que ninguém confirmou
 * (`auto`: sem escolha à mão nem regra), que nunca viram Guardado sozinhas. Até 3 sugestões por item, a primeira
 * é a última categoria usada para o mesmo destino; transferência sem histórico sugere a que o yield reconheceu.
 */
export function inboxItems(txns: Txn[], month: Month, cat: Cat, auto: (t: Txn) => boolean, confirmed: (t: Txn) => string | null, spending: (id: string) => boolean): InboxItem[] {
  // as mais usadas pela pessoa completam as sugestões das compras sem histórico
  const used = new Map<string, number>()
  for (const t of txns) { const id = confirmed(t); if (id && spending(id)) used.set(id, (used.get(id) ?? 0) + 1) }
  const popular = [...used].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return txns
    .filter(t => monthOf(t.date) === month && t.amountCents < 0)
    .flatMap(t => {
      const c = cat(t)
      const transfer = c !== null && OWN_ACCOUNT.has(c.id) && auto(t)
      if (c !== null && !transfer) return []
      const first = transfer ? suggestTransferCategory(t, txns, confirmed, c.id) : null
      const lastId = first ? (first.last ? first.categoryId : null) : lastCategoryFor(t, txns, confirmed)
      const ids = transfer ? [first!.categoryId, 'transferencia', 'investimento'] : [...(lastId ? [lastId] : []), ...popular]
      const suggestions = [...new Set(ids)].slice(0, 3).map(id => ({ categoryId: id, last: id === lastId }))
      return [{ txn: t, transfer, lastId, suggestions }]
    })
    .sort((a, b) => b.txn.date.localeCompare(a.txn.date) || b.txn.amountCents - a.txn.amountCents)
}

/** O outro lado do par entre contas suas: mesma quantia ao contrário, na outra conta, apontando de volta, na data mais próxima. */
export function pairedTxn(t: Txn, txns: Txn[], transfers: Map<string, { otherAccountId: string }>): Txn | null {
  const link = transfers.get(t.id)
  if (!link) return null
  const days = (x: Txn) => Math.abs(Date.parse(x.date) - Date.parse(t.date))
  return txns.filter(x => x.accountId === link.otherAccountId && x.amountCents === -t.amountCents && transfers.get(x.id)?.otherAccountId === t.accountId)
    .sort((a, b) => days(a) - days(b))[0] ?? null
}
