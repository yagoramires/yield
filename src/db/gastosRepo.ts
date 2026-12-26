import type { ISODate } from '../domain/types.ts'
import type { Db } from './db.ts'
import type { Account, CategoryRule, Txn } from '../domain/records.ts'
import type { ManualSub, PriceSet } from '../domain/assinaturas.ts'
import type { PlanCategory, PlanKind } from '../domain/categoriaPlano.ts'

export interface GastosData { accounts: Account[]; txns: Txn[]; categories: PlanCategory[]; rules: CategoryRule[]; overrides: Record<string, string> /* fingerprint → categoryId */; dismissed: string[] /* merchantKey */; pluggyItems: { itemId: string; label: string }[]; ownerNames: string[] /* variações do nome do titular, para Pix entre contas suas */; companyNames: string[] /* nome ou CNPJ da empresa do titular: o que ela paga é Receita */; ruleSuggestionsDismissed: string[] /* padrões que o usuário não quer virar regra */; canceledSubs: Record<string, ISODate> /* merchantKey → dia em que a pessoa marcou "cancelei" */; confirmedSubs?: string[] /* merchantKey que a pessoa disse "é assinatura" */; aliases?: Record<string, string> /* descrição normalizada → nome que a pessoa deu */; paidOff?: Record<string, ISODate> /* chave da compra parcelada → dia em que a pessoa disse que quitou */; subPrices?: Record<string, PriceSet> /* merchantKey → valor informado pela pessoa */; manualSubs?: Record<string, ManualSub> /* chave → assinatura adicionada à mão */ }

type TxnInput = Omit<Txn, 'id' | 'accountId'>

const TXN_COLS = `id, account_id AS "accountId", date, description, amount_cents AS "amountCents", pending, installment,
  operation_type AS "operationType", fingerprint, source_key AS "sourceKey", pluggy_category AS "pluggyCategory", updated_by AS "updatedBy"`

const SUGGESTIONS_KEY = 'categorias.sugestoesRecusadas'
// shortcut: a sub fica num JSON (filha → pai) no meta, sem migração; vira coluna parent_id quando houver migração para isso
const PARENTS_KEY = 'categorias.pai'
const CONFIRMED_KEY = 'assinaturas.confirmadas'
const ALIASES_KEY = 'gastos.apelidos'
const PAID_OFF_KEY = 'parcelas.quitadas'
const SUB_PRICES_KEY = 'assinaturas.valores'
const MANUAL_SUBS_KEY = 'assinaturas.manuais'
const CAT_COLS = 'id, name, counts_as_spending AS "countsAsSpending", builtin, icon, color'

const readMeta = async <T>(db: Db, key: string, empty: T): Promise<T> => {
  const [row] = await db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])
  return row ? JSON.parse(row.value) as T : empty
}
const writeMeta = (db: Db, key: string, value: unknown) =>
  db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)])

export async function loadGastos(db: Db): Promise<GastosData> {
  const [accounts, txns, categories, rules, overrides, dismissed, pluggyItems, owner, company, refused, canceled, parents, confirmed, aliases, paidOff, subPrices, manualSubs] = await Promise.all([
    db.select<Account>('SELECT id, source, external_id AS "externalId", institution, name, kind, number, item_id AS "itemId", last_sync_at AS "lastSyncAt", balance_cents AS "balanceCents", balance_at AS "balanceAt" FROM accounts ORDER BY institution, name'),
    db.select<Txn>(`SELECT ${TXN_COLS} FROM transactions ORDER BY date, id`),
    db.select<PlanCategory>(`SELECT ${CAT_COLS}, plan_kind AS "planKind" FROM categories ORDER BY builtin DESC, row_seq`)
      // shortcut: sem a coluna plan_kind (migração 20261224000100 ainda não aplicada) carrega sem ela; tirar quando ela estiver aplicada
      .catch(() => db.select<PlanCategory>(`SELECT ${CAT_COLS} FROM categories ORDER BY builtin DESC, row_seq`)),
    db.select<CategoryRule>('SELECT id, pattern, category_id AS "categoryId", updated_by AS "updatedBy" FROM category_rules ORDER BY pattern'),
    db.select<{ fingerprint: string; categoryId: string }>('SELECT fingerprint, category_id AS "categoryId" FROM category_overrides'),
    db.select<{ merchantKey: string }>('SELECT merchant_key AS "merchantKey" FROM subscription_dismissals ORDER BY merchant_key'),
    db.select<{ itemId: string; label: string }>('SELECT item_id AS "itemId", label FROM pluggy_items ORDER BY label'),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'gastos.titular'"),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'gastos.empresa'"),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [SUGGESTIONS_KEY]),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'assinaturas.canceladas'"),
    readMeta<Record<string, string>>(db, PARENTS_KEY, {}),
    readMeta<string[]>(db, CONFIRMED_KEY, []),
    readMeta<Record<string, string>>(db, ALIASES_KEY, {}),
    readMeta<Record<string, ISODate>>(db, PAID_OFF_KEY, {}),
    readMeta<Record<string, PriceSet>>(db, SUB_PRICES_KEY, {}),
    readMeta<Record<string, ManualSub>>(db, MANUAL_SUBS_KEY, {}),
  ])
  const ids = new Set(categories.map(c => c.id))
  return {
    accounts,
    txns: txns.map(t => ({ ...t, pending: !!t.pending })),
    categories: categories.map(c => ({ ...c, countsAsSpending: !!c.countsAsSpending, builtin: !!c.builtin, planKind: c.planKind ?? null, parentId: ids.has(parents[c.id]) ? parents[c.id] : null })),
    rules,
    overrides: Object.fromEntries(overrides.map(o => [o.fingerprint, o.categoryId])),
    dismissed: dismissed.map(d => d.merchantKey),
    pluggyItems,
    ownerNames: owner[0] ? JSON.parse(owner[0].value) as string[] : [],
    companyNames: company[0] ? JSON.parse(company[0].value) as string[] : [],
    ruleSuggestionsDismissed: refused[0] ? JSON.parse(refused[0].value) as string[] : [],
    canceledSubs: canceled[0] ? JSON.parse(canceled[0].value) as Record<string, ISODate> : {},
    confirmedSubs: confirmed,
    aliases,
    paidOff,
    subPrices,
    manualSubs,
  }
}

export async function saveOwnerNames(db: Db, names: string[]): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('gastos.titular', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(names)])
}

export async function saveCompanyNames(db: Db, names: string[]): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('gastos.empresa', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(names)])
}

export async function upsertAccount(db: Db, a: Omit<Account, 'id'>): Promise<string> {
  // last_sync_at fica de fora do UPDATE: só setLastSync grava.
  await db.execute(
    `INSERT INTO accounts (id, source, external_id, institution, name, kind, number, item_id, last_sync_at, balance_cents, balance_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (owner_id, external_id) DO UPDATE SET institution = excluded.institution, name = excluded.name, kind = excluded.kind, number = excluded.number, item_id = excluded.item_id,
       balance_cents = COALESCE(excluded.balance_cents, accounts.balance_cents), balance_at = COALESCE(excluded.balance_at, accounts.balance_at)`,
    [crypto.randomUUID(), a.source, a.externalId, a.institution, a.name, a.kind, a.number, a.itemId, a.lastSyncAt, a.balanceCents ?? null, a.balanceAt ?? null],
  )
  return (await db.select<{ id: string }>('SELECT id FROM accounts WHERE external_id = ?', [a.externalId]))[0].id
}

export async function deleteAccount(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM accounts WHERE id = ?', [id])
}

export async function setLastSync(db: Db, accountId: string, at: string): Promise<void> {
  await db.execute('UPDATE accounts SET last_sync_at = ? WHERE id = ?', [at, accountId])
}

async function insertRow(db: Db, accountId: string, t: TxnInput & { id?: string }) {
  await db.execute(
    'INSERT INTO transactions (id, account_id, date, description, amount_cents, pending, installment, operation_type, fingerprint, source_key, pluggy_category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [t.id ?? crypto.randomUUID(), accountId, t.date, t.description, t.amountCents, t.pending ? 1 : 0, t.installment, t.operationType, t.fingerprint, t.sourceKey, t.pluggyCategory ?? null],
  )
}

export async function replaceWindow(db: Db, accountId: string, from: ISODate, txns: TxnInput[]): Promise<{ inserted: number; removed: number }> {
  const keys = txns.map(t => t.sourceKey)
  // Uma data convertida de fuso pode cair antes de `from`; sem apagar pelo sourceKey o UNIQUE quebraria toda sincronização.
  const where = `account_id = ? AND (date >= ?${keys.length ? ` OR source_key IN (${keys.map(() => '?').join(', ')})` : ''})`
  const params = [accountId, from, ...keys]
  const old = (await db.select<Txn>(`SELECT ${TXN_COLS} FROM transactions WHERE ${where}`, params)).map(t => ({ ...t, pending: !!t.pending }))
  await db.execute(`DELETE FROM transactions WHERE ${where}`, params)
  try {
    for (const t of txns) await insertRow(db, accountId, t)
  } catch (e) {
    // desfaz o que entrou e regrava a janela antiga
    await db.execute(`DELETE FROM transactions WHERE account_id = ? AND source_key IN (${keys.map(() => '?').join(', ')})`, [accountId, ...keys])
    for (const t of old) await insertRow(db, accountId, t)
    throw e
  }
  const before = new Set(old.map(t => t.sourceKey)), now = new Set(keys)
  return { inserted: keys.filter(k => !before.has(k)).length, removed: old.filter(t => !now.has(t.sourceKey)).length }
}

export async function insertTxns(db: Db, accountId: string, txns: TxnInput[]): Promise<{ inserted: number; skipped: number }> {
  let inserted = 0
  for (const t of txns) {
    if ((await db.select('SELECT 1 FROM transactions WHERE source_key = ?', [t.sourceKey])).length) continue
    await insertRow(db, accountId, t)
    inserted++
  }
  return { inserted, skipped: txns.length - inserted }
}

export async function saveCategory(db: Db, name: string, countsAsSpending: boolean, look: { icon: string | null; color: string | null } = { icon: null, color: null }): Promise<string> {
  const id = crypto.randomUUID()
  await db.execute('INSERT INTO categories (id, name, counts_as_spending, builtin, icon, color) VALUES (?, ?, ?, 0, ?, ?)', [id, name, countsAsSpending ? 1 : 0, look.icon, look.color])
  return id
}

// "Conta como gasto" só muda nas do usuário: o app trata receita, transferência, fatura e investimento pelo id.
export async function updateCategory(db: Db, id: string, f: { name: string; icon: string | null; color: string | null; countsAsSpending: boolean }): Promise<void> {
  await db.execute(
    'UPDATE categories SET name = ?, icon = ?, color = ?, counts_as_spending = CASE WHEN builtin = 1 THEN counts_as_spending ELSE ? END WHERE id = ?',
    [f.name, f.icon, f.color, f.countsAsSpending ? 1 : 0, id],
  )
}

/**
 * Apaga uma categoria do usuário. Com `moveTo`, as compras escolhidas à mão, as regras, as linhas e as metas do orçamento vão para ela;
 * sem, as escolhas e regras somem (a compra volta para a categoria automática) e a linha do orçamento fica sem categoria.
 * Move antes de apagar: sem transação no plugin, uma falha no meio deixa a categoria, nunca perde dado.
 */
export async function deleteCategory(db: Db, id: string, moveTo: string | null): Promise<void> {
  if ((await db.select('SELECT 1 FROM categories WHERE id = ? AND builtin = 1', [id])).length) throw new Error('Categoria padrão não pode ser apagada')
  if (moveTo) {
    for (const table of ['category_overrides', 'category_rules', 'budget_lines', 'budget_overrides']) await db.execute(`UPDATE ${table} SET category_id = ? WHERE category_id = ?`, [moveTo, id])
    // a meta vai junto, sem passar por cima de uma meta que o destino já tenha no mesmo mês
    await db.execute("UPDATE budget_goals g SET key = 'cat:' || ? WHERE key = 'cat:' || ? AND NOT EXISTS (SELECT 1 FROM budget_goals d WHERE d.month = g.month AND d.key = 'cat:' || ?)", [moveTo, id, moveTo])
  }
  await db.execute("DELETE FROM budget_goals WHERE key = 'cat:' || ?", [id])
  await db.execute('DELETE FROM categories WHERE id = ?', [id])
  // as subs dela viram categorias de cima
  const parents = await readMeta<Record<string, string>>(db, PARENTS_KEY, {})
  await writeMeta(db, PARENTS_KEY, Object.fromEntries(Object.entries(parents).filter(([child, parent]) => child !== id && parent !== id)))
}

/** Grava como a categoria entra no plano do mês; `null` volta ao automático. Supõe a coluna plan_kind (migração 20261224000100). */
export async function setCategoryPlanKind(db: Db, id: string, kind: PlanKind | null): Promise<void> {
  await db.execute('UPDATE categories SET plan_kind = ? WHERE id = ?', [kind, id])
}

/** Põe a categoria dentro de outra (vira sub) ou, com `null`, de volta ao primeiro nível. Só um nível: o pai não pode ser sub. */
export async function setCategoryParent(db: Db, id: string, parentId: string | null): Promise<void> {
  const parents = await readMeta<Record<string, string>>(db, PARENTS_KEY, {})
  if (parentId && (parentId === id || parents[parentId] || Object.values(parents).includes(id))) throw new Error('Subcategoria fica só um nível abaixo de uma categoria')
  const next = { ...parents }
  if (parentId) next[id] = parentId; else delete next[id]
  await writeMeta(db, PARENTS_KEY, next)
}

export async function confirmSubscription(db: Db, merchantKey: string): Promise<void> {
  const list = await readMeta<string[]>(db, CONFIRMED_KEY, [])
  if (!list.includes(merchantKey)) await writeMeta(db, CONFIRMED_KEY, [...list, merchantKey])
}

const patchMeta = async <T>(db: Db, key: string, ids: string[], value: T | null): Promise<void> => {
  const next = await readMeta<Record<string, T>>(db, key, {})
  for (const id of ids) if (value) next[id] = value; else delete next[id]
  await writeMeta(db, key, next)
}

/** Nome que a pessoa dá a uma cobrança (por descrição normalizada); vazio volta ao nome do extrato. */
export const saveAlias = (db: Db, norms: string[], alias: string): Promise<void> => patchMeta(db, ALIASES_KEY, norms, alias.trim().slice(0, 60) || null)

/** Marca compras parceladas como quitadas em `day`, sem esperar o banco; `null` desfaz. */
export const setPurchasesPaidOff = (db: Db, keys: string[], day: ISODate | null): Promise<void> => patchMeta(db, PAID_OFF_KEY, keys, day)

/** Valor novo de uma assinatura, antes de a cobrança chegar; `null` volta ao da última cobrança. */
export const setSubscriptionPrice = (db: Db, merchantKey: string, price: PriceSet | null): Promise<void> => patchMeta(db, SUB_PRICES_KEY, [merchantKey], price)

/** Assinatura adicionada à mão (cria ou edita); `null` apaga. */
export const saveManualSubscription = (db: Db, merchantKey: string, sub: ManualSub | null): Promise<void> => patchMeta(db, MANUAL_SUBS_KEY, [merchantKey], sub)

export async function dismissRuleSuggestion(db: Db, pattern: string): Promise<void> {
  const [row] = await db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [SUGGESTIONS_KEY])
  const list = row ? JSON.parse(row.value) as string[] : []
  if (!list.includes(pattern)) await db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [SUGGESTIONS_KEY, JSON.stringify([...list, pattern])])
}

export async function saveRule(db: Db, pattern: string, categoryId: string): Promise<void> {
  await db.execute(
    'INSERT INTO category_rules (id, pattern, category_id) VALUES (?, ?, ?) ON CONFLICT (owner_id, pattern) DO UPDATE SET category_id = excluded.category_id',
    [crypto.randomUUID(), pattern, categoryId],
  )
}

export async function deleteRule(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM category_rules WHERE id = ?', [id])
}

export async function setOverride(db: Db, fingerprint: string, categoryId: string | null): Promise<void> {
  if (categoryId === null) await db.execute('DELETE FROM category_overrides WHERE fingerprint = ?', [fingerprint])
  else await db.execute('INSERT INTO category_overrides (fingerprint, category_id) VALUES (?, ?) ON CONFLICT (owner_id, fingerprint) DO UPDATE SET category_id = excluded.category_id', [fingerprint, categoryId])
}

/** "Cancelei" (com o dia) ou null para desfazer. */
export async function setSubscriptionCanceled(db: Db, current: Record<string, ISODate>, merchantKey: string, day: ISODate | null): Promise<void> {
  const next = { ...current }
  if (day) next[merchantKey] = day; else delete next[merchantKey]
  await db.execute("INSERT INTO meta (key, value) VALUES ('assinaturas.canceladas', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(next)])
}

export async function dismissSubscription(db: Db, merchantKey: string): Promise<void> {
  await db.execute('INSERT INTO subscription_dismissals (merchant_key) VALUES (?) ON CONFLICT DO NOTHING', [merchantKey])
}

export async function savePluggyItem(db: Db, itemId: string, label: string): Promise<void> {
  await db.execute('INSERT INTO pluggy_items (item_id, label) VALUES (?, ?) ON CONFLICT (owner_id, item_id) DO UPDATE SET label = excluded.label', [itemId, label])
}

// os investimentos lidos do item saem junto (as contas e lançamentos ficam, como antes)
export async function deletePluggyItem(db: Db, itemId: string): Promise<void> {
  await db.execute('DELETE FROM pluggy_items WHERE item_id = ?', [itemId])
  await db.execute('DELETE FROM pluggy_investments WHERE item_id = ?', [itemId])
}
