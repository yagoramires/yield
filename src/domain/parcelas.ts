import type { BudgetLine, Category, Txn } from './records.ts'
import { normalizeDescription } from './gastos.ts'
import { monthOf, monthsBetween } from './money.ts'
import type { Cents, ISODate, Month } from './types.ts'

/**
 * Compra parcelada no cartão, montada das parcelas que a Pluggy trouxe. Cada banco manda de um jeito:
 * - XP: a 1ª com a data da compra e as outras com a do dia seguinte, mesmo cobradas mês a mês; antecipando, as que faltam chegam todas juntas.
 * - Nubank: cada parcela com a data da fatura; antecipando, as restantes caem no mesmo dia.
 * - Mercado Pago: mês a mês, com a do mês seguinte já pendente; a descrição pode encurtar no meio ("…*MERCADOLIVRE" → "…*MERC").
 * Em todos, a 1ª parcela pode ter centavos a mais (arredondamento).
 */
export interface Purchase {
  accountId: string; norm: string; name: string; total: number; amountCents: Cents /* da parcela mais recente */
  members: { n: number; date: ISODate; amountCents: Cents; txnId: string }[]; maxN: number
  open: boolean // ainda falta parcela: a última não apareceu, ou há parcela com data futura
  paidOff?: ISODate // a pessoa disse que quitou neste dia e o banco ainda não mostrou: fechada por ela
  keys: Set<string> // chaves de sugestão de todas as variações ("parc:conta|descrição|total|valor"), para achar as linhas do plano
}

const nOf = (t: Txn) => t.installment?.match(/^(\d+)\/(\d+)$/)
// centavos de arredondamento entre a 1ª parcela e as outras
const near = (a: Cents, b: Cents) => Math.abs(a - b) <= Math.max(5, Math.round(Math.max(a, b) * 0.01))
const sameDesc = (a: string, b: string) => a === b || a.startsWith(b) || b.startsWith(a)
export const parcKey = (accountId: string, norm: string, total: number, amountCents: Cents) => `parc:${accountId}|${norm}|${total}|${amountCents}`

export function purchases(txns: Txn[], today: ISODate, paidOff: Record<string, ISODate> = {} /* chave da compra → dia */): Purchase[] {
  const out: Purchase[] = []
  for (const t of [...txns].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const m = nOf(t)
    if (!m || t.amountCents >= 0) continue
    const n = Number(m[1]), total = Number(m[2]), amountCents = -t.amountCents, norm = normalizeDescription(t.description)
    if (total <= 1 || n < 1 || n > total) continue
    // duas compras iguais no mesmo lugar: a parcela que já existe na primeira vai para outra
    const p = out.find(p => p.accountId === t.accountId && p.total === total && near(p.amountCents, amountCents) && sameDesc(p.norm, norm) && !p.members.some(x => x.n === n))
    const key = parcKey(t.accountId, norm, total, amountCents)
    if (p) {
      p.members.push({ n, date: t.date, amountCents, txnId: t.id }); p.keys.add(key)
      if (n >= p.maxN) { p.maxN = n; p.name = t.description; p.amountCents = amountCents }
    } else out.push({ accountId: t.accountId, norm, name: t.description, total, amountCents, members: [{ n, date: t.date, amountCents, txnId: t.id }], maxN: n, open: true, keys: new Set([key]) })
  }
  // pelo calendário já teria terminado (ex.: a 1ª repetida pela XP, sozinha meses depois da compra ter fechado): fechada
  for (const p of out) {
    p.open = (p.maxN < p.total && rawInstallment(p, monthOf(today)) <= p.total) || p.members.some(x => x.date > today)
    // só vale para a compra que já existia no dia: outra igual, feita depois, segue em aberto
    const day = [...p.keys].flatMap(k => paidOff[k] ?? []).sort().at(-1)
    if (p.open && day && p.members.some(x => x.date <= day)) { p.open = false; p.paidOff = day }
  }
  return out
}

/**
 * Número da parcela que cai no mês. Banco que data cada parcela pela fatura (as datas andam de mês em mês): conta a partir da mais recente
 * até o mês; banco que data todas pela compra (datas coladas, como a XP): conta a partir da menor parcela.
 */
export function installmentIn(p: Purchase, month: Month): number | null {
  const n = rawInstallment(p, month)
  return n >= 1 && n <= p.total ? n : null
}

function rawInstallment(p: Purchase, month: Month): number {
  const ms = [...p.members].sort((a, b) => a.n - b.n)
  const glued = ms.some((x, i) => i > 0 && Math.abs(Date.parse(x.date) - Date.parse(ms[i - 1].date)) < 5 * 86_400_000)
  const until = ms.filter(x => monthOf(x.date) <= month)
  const anchor = glued || !until.length ? ms[0] : until[until.length - 1]
  if (monthOf(anchor.date) > month) return 0
  return anchor.n + monthsBetween(monthOf(anchor.date), month).length - 1
}

/**
 * Parcelas antecipadas: o banco manda as que faltam todas juntas, com a data da leitura (XP). Duas ou mais parcelas (todas da 2ª em diante)
 * da mesma compra na mesma data não são cobrança do mês: o dinheiro já saiu quando a pessoa antecipou.
 * Só no mês de `today`: a data é a da leitura, não a da antecipação, e os meses fechados ficam como o banco mandou.
 */
export function prepaidTxnIds(ps: Purchase[], today: ISODate): Set<string> {
  const out = new Set<string>()
  for (const p of ps) {
    const byDate = new Map<ISODate, Purchase['members']>()
    for (const m of p.members) if (m.n >= 2 && monthOf(m.date) === monthOf(today)) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m])
    for (const g of byDate.values()) if (g.length >= 2) for (const m of g) out.add(m.txnId)
  }
  return out
}

/** A compra de uma linha do plano aceita das sugestões (chave "parc:…@mês"); null para linha à mão ou compra que sumiu dos lançamentos. */
export const purchaseOfKey = (ps: Purchase[], sourceKey: string | null): Purchase | null =>
  sourceKey?.startsWith('parc:') ? ps.find(p => p.keys.has(sourceKey.replace(/@\d{4}-\d{2}$/, ''))) ?? null : null

/**
 * A parcela `n` já faz parte do que o cartão cobra, então não se soma à fatura: apareceu com data até `today` (a XP data todas pela
 * compra) ou é de um cartão que informa a fatura (`cardIds`), mesmo sem lançamento, como a antecipada que o banco ainda não mostrou.
 */
export const onCardBill = (p: Purchase | null, n: number | null, today: ISODate, cardIds: Set<string>): boolean =>
  !!p && (cardIds.has(p.accountId) || p.members.some(x => x.n === n && x.date <= today))

/** Descrições do extrato (normalizadas) por trás de uma linha de assinatura ou parcela do plano: é nelas que o apelido é guardado. */
export function normsOfKey(ps: Purchase[], sourceKey: string | null): string[] {
  if (!sourceKey || !/^(sub|parc):/.test(sourceKey)) return []
  return [...new Set([sourceKey.replace(/@\d{4}-\d{2}$/, ''), ...(purchaseOfKey(ps, sourceKey)?.keys ?? [])].map(k => k.split('|')[1]))].filter(Boolean)
}

/** O que falta de uma compra: as parcelas que ainda não apareceram até `today`. */
export function remaining(p: Purchase, today: ISODate): { count: number; cents: Cents } {
  const count = p.total - Math.max(0, ...p.members.filter(x => x.date <= today).map(x => x.n))
  return { count, cents: count * p.amountCents }
}

/**
 * Parcela do plano com a categoria que a compra tem hoje nos lançamentos (a da parcela mais recente): a gravada na linha é a de quando
 * ela entrou no plano e não acompanha a troca feita em Lançamentos.
 */
export function withPurchaseCategory(lines: BudgetLine[], ps: Purchase[], txns: Txn[], cat: (t: Txn) => Category | null): BudgetLine[] {
  const byId = new Map(txns.map(t => [t.id, t]))
  return lines.map(l => {
    const p = purchaseOfKey(ps, l.sourceKey), last = p && byId.get(p.members.find(x => x.n === p.maxN)!.txnId)
    const c = last && cat(last)
    return c ? { ...l, categoryId: c.id } : l
  })
}

/**
 * Linhas de parcela do plano (aceitas das sugestões), do mês `from` em diante, que não deveriam estar lá: compra já quitada no cartão
 * (antecipada ou terminada antes) e linha repetida da mesma compra no mesmo mês (fica a de número menor). A última parcela de verdade fica:
 * a que veio no cartão naquele mês ou, no banco que data tudo pela compra (1ª e 2ª coladas, como a XP), o mês em que o calendário fecha a compra.
 */
export function staleInstallmentLines(lines: BudgetLine[], ps: Purchase[], from: Month): BudgetLine[] {
  const out: BudgetLine[] = []
  const kept = new Set<string>()
  const ls = lines.filter(l => l.month >= from && l.installmentTotal !== null).sort((a, b) => (a.installmentCurrent ?? 0) - (b.installmentCurrent ?? 0))
  for (const l of ls) {
    const p = purchaseOfKey(ps, l.sourceKey)
    if (!p) continue
    if (!p.open) {
      const first = p.members.find(x => x.n === 1), second = p.members.find(x => x.n === 2)
      const byPurchase = !!first && !!second && Math.abs(Date.parse(second.date) - Date.parse(first.date)) < 5 * 86_400_000
      const real = p.members.some(x => x.n === l.installmentCurrent && monthOf(x.date) === l.month) || (!p.paidOff && byPurchase && installmentIn(p, l.month) === p.total)
      if (!real) { out.push(l); continue }
    }
    const k = `${l.month}|${ps.indexOf(p)}`
    if (kept.has(k)) out.push(l); else kept.add(k)
  }
  return out
}
