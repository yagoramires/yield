import type { BudgetLine, Category, Txn } from './records.ts'
import type { Cents, ISODate } from './types.ts'
import { displayName, normalizeDescription } from './gastos.ts'
import { monthOf } from './money.ts'

/** Valor que a pessoa informou para uma assinatura, e em que dia. */
export interface PriceSet { cents: Cents; day: ISODate }

/** Assinatura que a pessoa adicionou: as cobranças entram pelas palavras do extrato, sem esperar repetir nem ter valor parecido. */
export interface ManualSub { name: string; terms: string[] /* já normalizadas; qualquer uma serve */; cents: Cents; day: ISODate /* em que informou */; due: ISODate /* próxima cobrança informada */; period: 'mensal' | 'anual' }

export interface Subscription { merchantKey: string; chargeId?: string /* a última cobrança, só nas automáticas */; name: string /* descrição mais recente, ou o nome que a pessoa deu */; manual?: { txnIds: string[] /* a cobrança de cada mês */; replaces: string[] /* chaves automáticas que ela substitui */; description: string | null /* da última cobrança */ }; accountId: string; categoryId: string | null; period: 'mensal' | 'anual'; amountCents: Cents /* positivo */; monthlyCents: Cents; yearlyCents: Cents; lastCents: Cents /* da última cobrança */; informed: boolean /* `amountCents` é o que a pessoa informou, ainda não cobrado */; lastDate: ISODate | null /* null: adicionada à mão e ainda sem cobrança */; nextDate: ISODate; active: boolean; canceledAt: ISODate | null /* marcada "cancelei" e sem cobrança depois */; refundedAt?: ISODate /* encerrada sozinha: a última cobrança teve estorno e a seguinte não veio */; charges: number; previousAmountCents: Cents | null /* só quando a última cobrança subiu */ }

const DAY = 86_400_000
/** Dias sem cobrar para contar como parada: na mensal, um mês pulado ainda não é (a mesma folga da detecção). */
export const STOPPED_AFTER = { mensal: 70, anual: 400 }
const ms = (d: ISODate) => Date.parse(`${d}T00:00:00Z`)
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

// soma meses no calendário, limitando ao último dia do mês de destino (31/01 + 1 mês = 28/02)
function addMonths(d: ISODate, n: number): ISODate {
  const [y, m, day] = d.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return iso(Date.UTC(y, m - 1 + n, Math.min(day, last)))
}

/** Começo da chave das adicionadas à mão, no lugar de "conta|descrição". */
export const MANUAL = 'manual:'

const WORDS: Record<string, string> = { vivo: 'telefonica', net: 'claro' } // a Vivo cobra como Telefônica Brasil e a NET, como Claro

/** Palavras do extrato para procurar, escritas pela pessoa (separadas por vírgula) ou tiradas do nome da assinatura. */
export const termsOf = (text: string): string[] => [...new Set(text.split(',').map(normalizeDescription).filter(w => w.length >= 3))]
export const defaultTerms = (name: string): string[] => termsOf(name).flatMap(w => (WORDS[w] ? [w, WORDS[w]] : [w]))

// como o banco descreve o pagamento, e não quem recebeu
const GENERIC = new Set('debito automatico pagamento pagto pgto conta boleto efetuado efetuada cobranca fatura pix transferencia enviado enviada pelo para via compra cartao credito mensal mensalidade plano servico servicos ltda brasil com das dos'.split(' '))
/** Quem recebe, em palavras: o mesmo na conta escrita à mão, no Pix, no boleto e no débito automático ("Vivo" e "TELEFONICA BRASIL" dão igual). */
export const payeeWords = (text: string): string[] => normalizeDescription(text).split(' ').filter(w => w.length >= 3 && !GENERIC.has(w)).map(w => WORDS[w] ?? w)

const autoKey = (t: Txn) => `${t.accountId}|${normalizeDescription(t.description)}`

/** Gastos que têm uma das palavras inteira na descrição ("tim" não pega "investimento"), do mais antigo ao mais novo. */
export function chargesOf(txns: Txn[], cat: (t: Txn) => Category | null, terms: string[]): Txn[] {
  return txns.filter(t => {
    if (t.amountCents >= 0 || t.installment !== null) return false
    const norm = ` ${normalizeDescription(t.description)} `
    return terms.some(w => norm.includes(` ${w} `)) && (cat(t)?.countsAsSpending ?? true)
  }).sort((a, b) => a.date.localeCompare(b.date))
}

/** A primeira cobrança a partir de `from`, de período em período, que não ficou mais de 10 dias para trás. */
export function nextDue(from: ISODate, period: ManualSub['period'], today: ISODate): ISODate {
  const step = period === 'anual' ? 12 : 1, limit = iso(ms(today) - 10 * DAY)
  let n = 0
  while (addMonths(from, n) < limit) n += step
  return addMonths(from, n)
}

function fromManual(merchantKey: string, m: ManualSub, g: Txn[], cat: (t: Txn) => Category | null, today: ISODate, canceled?: ISODate): Subscription {
  const last = g.at(-1), before = g.at(-2)
  // o valor informado vale até a próxima cobrança
  const informed = !last || (last.date <= m.day && -last.amountCents !== m.cents)
  const amountCents = informed ? m.cents : -last.amountCents
  // a data informada também, a menos que a cobrança dela já tenha vindo
  const from = last && ms(m.due) <= ms(last.date) + 10 * DAY ? addMonths(last.date, m.period === 'anual' ? 12 : 1) : m.due
  const canceledAt = canceled && (!last || last.date <= canceled) ? canceled : null
  return {
    merchantKey, name: m.name, accountId: last?.accountId ?? '', categoryId: last ? cat(last)?.id ?? null : 'assinaturas', period: m.period, amountCents,
    manual: { txnIds: [...new Map(g.map(t => [monthOf(t.date), t.id])).values()], replaces: [...new Set(g.map(autoKey))], description: last?.description ?? null },
    monthlyCents: m.period === 'mensal' ? amountCents : Math.round(amountCents / 12),
    yearlyCents: m.period === 'mensal' ? amountCents * 12 : amountCents,
    lastCents: last ? -last.amountCents : amountCents, informed, lastDate: last?.date ?? null, nextDate: nextDue(from, m.period, today),
    active: !canceledAt, canceledAt, charges: g.length, // só sai da lista quando a pessoa cancela: a cobrança pode cair numa conta fora do app
    previousAmountCents: !informed && before && amountCents > -before.amountCents ? -before.amountCents : null,
  }
}

const near = (a: Cents, b: Cents) => Math.abs(a - b) <= b * 0.15
const gaps = (g: Txn[]) => g.slice(1).map((t, i) => Math.round((ms(t.date) - ms(g[i].date)) / DAY))
const monthly = (days: number) => days >= 25 && days <= 35
/** O fim da lista, enquanto as cobranças vierem de mês em mês: um buraco ou troca de nome lá atrás não conta contra. */
const lastRun = (g: Txn[]) => g.slice(gaps(g).map(monthly).lastIndexOf(false) + 1)
// das 4 últimas, no máximo uma mudou de valor (o reajuste): gastos parecidos por acaso não têm os mesmos centavos
const samePrice = (g: Txn[]) => g.slice(-3).filter((t, i) => t.amountCents === g.slice(-4)[i].amountCents).length >= 2

/** Reajuste: veio no lugar da próxima cobrança (mesmo dia do mês, com folga de fim de semana) por até 50% a mais ou a menos. */
const repriced = (t: Txn, last: Txn) => Math.abs(ms(t.date) - ms(addMonths(last.date, 1))) <= 4 * DAY && Math.abs(t.amountCents - last.amountCents) <= -last.amountCents * 0.5

/** Continua a sequência pelas cobranças de valor reajustado que vieram depois dela. */
function follow(run: Txn[], g: Txn[]): Txn[] {
  const last = run[run.length - 1], off = (t: Txn) => Math.abs(t.amountCents - last.amountCents)
  const next = g.filter(t => repriced(t, last)).sort((a, b) => off(a) - off(b))[0]
  return next ? follow([...run, next], g) : run
}

/** Categorias em que a cobrança de todo mês é conta fixa mesmo com o valor mudando (ex.: celular). */
const BILLS = ['contas', 'assinaturas']
/** Categorias da Pluggy que são sempre serviço mensal: a primeira cobrança já basta. */
const SERVICE = /telecom|streaming|insurance/i
const brand = (t: Txn) => normalizeDescription(displayName(t.description)).replace(/^pix (enviado )?para /, '').split(' ')[0]

/** Quais cobranças de um lojista (em ordem de data) formam a assinatura, e de quanto em quanto tempo; null se nenhuma. */
function recurring(g: Txn[], bill: boolean, service: boolean, price?: PriceSet): { g: Txn[]; period: 'mensal' | 'anual'; varies: boolean } | null {
  // valor estável nas 3 últimas: a 1ª fatura proporcional ou o preço de antes de um reajuste não desfazem a assinatura
  const recent = g.slice(-3).map(t => -t.amountCents), med = median(recent), days = gaps(g)
  // o reajuste que a pessoa informou também não: a cobrança nova já é esperada
  if ((price && near(-g[g.length - 1].amountCents, price.cents)) || recent.every(a => near(a, med))) {
    // mensal aceita um mês pulado (pago de outro jeito, como um Pix no lugar do débito automático), com pelo menos dois meses seguidos
    if (g.length >= 3 && days.every(n => monthly(n) || (n >= 55 && n <= 70)) && days.filter(monthly).length >= 2) return { g, period: 'mensal', varies: false }
    if (g.length >= 2 && days.every(n => n >= 350 && n <= 380)) return { g, period: 'anual', varies: false }
  }
  // no meio de compras avulsas do mesmo lojista (Apple, Petlove): só as de mesmo valor que vêm todo mês, e o reajuste delas
  // shortcut: uma por lojista (a de cobrança mais recente); separar em várias pede o valor na merchantKey
  const fixed = [...new Set(g.map(t => t.amountCents))]
    .map(a => follow(lastRun(g.filter(t => t.amountCents === a)), g)).filter(r => r.length >= 4 && samePrice(r)).map(r => ({ g: r, period: 'mensal' as const, varies: false }))
  const run = lastRun(g), any = { g: run, period: 'mensal' as const, varies: true }
  const found = [...fixed, ...(bill && run.length >= 4 ? [any] : [])].sort((a, b) => b.g[b.g.length - 1].date.localeCompare(a.g[a.g.length - 1].date))[0]
  return found ?? (bill && service && run.length === g.length ? any : null)
}

export function detectSubscriptions(txns: Txn[], cat: (t: Txn) => Category | null, dismissed: string[], today: ISODate, canceled: Record<string, ISODate> = {}, prices: Record<string, PriceSet> = {}, manual: Record<string, ManualSub> = {}): Subscription[] {
  const out: Subscription[] = []
  const claimed = new Set<Txn>() // a cobrança de uma adicionada à mão não vira também uma automática
  for (const [key, m] of Object.entries(manual)) {
    const g = chargesOf(txns, cat, m.terms)
    for (const t of g) claimed.add(t)
    out.push(fromManual(key, m, g, cat, today, canceled[key]))
  }
  // loja que às vezes vem marcada como serviço (capinha de celular vira "telecom"): não vale a regra da primeira cobrança
  const stores = new Set(txns.filter(t => t.pluggyCategory && t.amountCents < 0 && !SERVICE.test(t.pluggyCategory)).map(brand))
  const groups = new Map<string, Txn[]>()
  const pending = new Map<string, Txn[]>()
  for (const t of txns) {
    const c = cat(t)
    if (claimed.has(t) || t.amountCents >= 0 || t.installment !== null || (c !== null && !c.countsAsSpending)) continue
    const norm = normalizeDescription(t.description)
    if (!norm) continue
    const key = `${t.accountId}|${norm}`
    if (dismissed.includes(key)) continue
    // pendente ainda pode mudar de valor ou sumir: não entra na detecção, só mostra que o mês já foi cobrado
    const into = t.pending ? pending : groups
    into.set(key, [...(into.get(key) ?? []), t])
  }
  for (const [merchantKey, all] of groups) {
    all.sort((a, b) => a.date.localeCompare(b.date))
    const price = prices[merchantKey] as PriceSet | undefined
    const newest = all[all.length - 1]
    const found = recurring(all, BILLS.includes(cat(newest)?.id ?? ''), SERVICE.test(newest.pluggyCategory ?? '') && !stores.has(brand(newest)), price)
    if (!found) continue
    const { g, period, varies } = found
    const last = g[g.length - 1], med = median(g.slice(-3).map(t => -t.amountCents))
    // só vale a pendente perto da data esperada (até 10 dias antes): uma compra avulsa no mesmo lojista não paga a assinatura
    const expected = ms(addMonths(last.date, period === 'anual' ? 12 : 1)) - 10 * DAY
    // no cartão a pendente às vezes vem com a cidade grudada no nome ("PETLOVE SAUDSAO PAULO"): aí só vale com valor parecido
    const waiting = [...pending].flatMap(([k, ts]) => (k.startsWith(merchantKey) ? ts.filter(t => (varies && k === merchantKey) || near(-t.amountCents, med) || (!!price && near(-t.amountCents, price.cents))) : []))
    const charge = waiting.filter(t => ms(t.date) >= expected).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
      ?? (period === 'mensal' ? [...pending].flatMap(([k, ts]) => (k.startsWith(merchantKey) ? ts : [])).find(t => repriced(t, last)) : undefined) ?? last
    // o valor segue a última cobrança, mesmo pendente; o informado vale até cobrar de novo depois do dia em que foi informado
    const informed = !!price && charge.date <= price.day
    const amountCents = informed ? price!.cents : -charge.amountCents
    const previous = informed || charge !== last ? last : g[g.length - 2], before = previous ? -previous.amountCents : null
    const charged = charge.date
    const sinceLast = Math.round((ms(today) - ms(charged)) / DAY)
    // serviço que não chegou a repetir 4 vezes e parou: era um pagamento avulso, não uma assinatura parada
    if (varies && g.length < 4 && sinceLast > STOPPED_AFTER.mensal) continue
    // cancelada vale até cobrar de novo depois do dia marcado (aí a pessoa assinou outra vez)
    const canceledAt = canceled[merchantKey] && charged <= canceled[merchantKey] ? canceled[merchantKey] : null
    // estorno (mesmo parcial) da última cobrança e a seguinte com mais de 10 dias de atraso: foi cancelada
    const nextDate = addMonths(charged, period === 'anual' ? 12 : 1)
    const refund = ms(today) > ms(nextDate) + 10 * DAY ? txns.find(t => t.amountCents > 0 && t.date >= charged && autoKey(t) === merchantKey) : undefined
    out.push({
      merchantKey, name: last.description, accountId: last.accountId, categoryId: cat(charge)?.id ?? null, period, amountCents,
      monthlyCents: period === 'mensal' ? amountCents : Math.round(amountCents / 12),
      yearlyCents: period === 'mensal' ? amountCents * 12 : amountCents,
      lastCents: -charge.amountCents, informed, chargeId: charge.id,
      lastDate: charged,
      nextDate,
      active: !canceledAt && !refund && sinceLast <= STOPPED_AFTER[period], canceledAt, refundedAt: refund?.date, charges: g.length,
      previousAmountCents: before !== null && Math.round(((amountCents - before) / before) * 100) > 0 ? before : null,
    })
  }
  return out.sort((a, b) => b.monthlyCents - a.monthlyCents)
}

/**
 * Linhas de assinatura do plano com o valor de hoje: a do mês da última cobrança leva o que foi cobrado, as dos meses seguintes o valor atual.
 * A gravada na linha é a de quando ela entrou no plano; meses antes da última cobrança ficam como estão.
 */
export function withSubscriptionPrice(lines: BudgetLine[], subs: Subscription[]): BudgetLine[] {
  const byKey = new Map(subs.filter(s => s.active).map(s => [`sub:${s.merchantKey}`, s]))
  return lines.map(l => {
    const s = l.sourceKey ? byKey.get(l.sourceKey.replace(/@\d{4}-\d{2}$/, '')) : undefined
    const charged = s?.lastDate ? monthOf(s.lastDate) : ''
    if (!s || l.month < charged) return l
    const amountCents = l.month === charged ? s.lastCents : s.amountCents
    return amountCents === l.amountCents ? l : { ...l, amountCents }
  })
}
