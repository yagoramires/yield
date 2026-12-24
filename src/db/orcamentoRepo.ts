import { POTES, type Pote } from '../domain/potes.ts'
import type { Cents, Month } from '../domain/types.ts'
import type { Db } from './db.ts'
import type { BudgetLine, Goal, IncomeSource, PjConfig } from '../domain/records.ts'
import type { PlanOverride } from '../domain/planoAuto.ts'

export const DEFAULT_PJ: PjConfig = { proLaborePct: 28, irpjPct: 6, inssPct: 11, contabilidadeCents: 0, outrosCents: 0, dasCents: 0 }
export interface OrcamentoData { months: Month[]; lines: BudgetLine[]; dismissed: { month: Month; key: string }[]; sources: IncomeSource[]; goals: Goal[]; fixedCategories: string[]; reservas: string[] /* destinos de investimento que são reserva (chave de investDest) */; reservaLinks: Record<string, string[]> /* reserva → investimentos da Pluggy ligados à mão */ }

// categorias de gasto que contam como custo fixo no orçamento; as outras (e as que o usuário cria) são variáveis
export const FIXAS_PADRAO = ['moradia', 'contas', 'saude', 'educacao', 'impostos-e-taxas', 'assinaturas']

// versões antigas guardavam um investimento só por reserva
const linksOf = (r: Record<string, string | string[]>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v : [v]]))

export async function loadOrcamento(db: Db): Promise<OrcamentoData> {
  const [months, lines, dismissed, sources, goals, fixas, reservas, links] = await Promise.all([
    db.select<{ month: Month }>('SELECT month FROM budget_months ORDER BY month'),
    db.select<BudgetLine>(`SELECT id, month, kind, name, amount_cents AS "amountCents", recurring, position, category_id AS "categoryId",
      installment_current AS "installmentCurrent", installment_total AS "installmentTotal", source_id AS "sourceId", source_key AS "sourceKey", grupo, updated_by AS "updatedBy"
      FROM budget_lines ORDER BY month, position`),
    db.select<{ month: Month; key: string }>('SELECT month, key FROM budget_dismissals ORDER BY month, key'),
    db.select<IncomeSource>(`SELECT id, name, kind, gross_cents AS "grossCents", pro_labore_pct AS "proLaborePct", irpj_pct AS "irpjPct", inss_pct AS "inssPct",
      contabilidade_cents AS "contabilidadeCents", outros_cents AS "outrosCents", das_cents AS "dasCents", net_cents AS "netCents", source_key AS "sourceKey", dependents FROM income_sources ORDER BY name`),
    db.select<Goal>('SELECT month, key, amount_cents AS "amountCents" FROM budget_goals ORDER BY month, key'),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'orcamento.fixas'"),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'orcamento.reservas'"),
    db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'orcamento.reservaLinks'"),
  ])
  return { months: months.map(m => m.month), lines: lines.map(l => ({ ...l, recurring: !!l.recurring })), dismissed, sources, goals, fixedCategories: fixas.length ? JSON.parse(fixas[0].value) as string[] : FIXAS_PADRAO, reservas: reservas.length ? JSON.parse(reservas[0].value) as string[] : [], reservaLinks: links.length ? linksOf(JSON.parse(links[0].value) as Record<string, string | string[]>) : {} }
}

const insertLine = (db: Db, id: string, l: Omit<BudgetLine, 'id'>) => db.execute(
  `INSERT INTO budget_lines (id, month, kind, name, amount_cents, recurring, position, category_id, installment_current, installment_total, source_id, source_key, grupo)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [id, l.month, l.kind, l.name, l.amountCents, l.recurring ? 1 : 0, l.position, l.categoryId, l.installmentCurrent, l.installmentTotal, l.sourceId, l.sourceKey, l.kind === 'saida' ? l.grupo ?? 'fixo' : null],
)

export async function createMonth(db: Db, month: Month, lines: Omit<BudgetLine, 'id' | 'month'>[]): Promise<'criado' | 'ja-existe'> {
  const r = await db.execute('INSERT INTO budget_months (month) VALUES (?) ON CONFLICT DO NOTHING', [month])
  if (!r.rowsAffected) return 'ja-existe'
  try {
    for (const l of lines) await insertLine(db, crypto.randomUUID(), { ...l, month })
  } catch (e) {
    await db.execute('DELETE FROM budget_months WHERE month = ?', [month])
    throw e
  }
  return 'criado'
}

/** Linhas num mês que já existe (ex.: o plano do mês anterior trazido para um mês criado vazio). */
export async function addLines(db: Db, month: Month, lines: Omit<BudgetLine, 'id' | 'month'>[]): Promise<void> {
  for (const l of lines) await insertLine(db, crypto.randomUUID(), { ...l, month })
}

/**
 * Apaga o mês com as linhas e as sugestões descartadas dele; as metas ficam, porque os meses seguintes as herdam.
 * Sem transação (o plugin usa um pool de conexões, e BEGIN numa não vale para a próxima): o mês sai por último, então se
 * parar no meio sobra um mês vazio e visível, que dá para excluir de novo — nunca linhas órfãs que voltariam num mês recriado.
 */
export async function deleteMonth(db: Db, month: Month): Promise<void> {
  await db.execute('DELETE FROM budget_lines WHERE month = ?', [month]) // sem depender do PRAGMA foreign_keys de cada conexão
  await db.execute('DELETE FROM budget_dismissals WHERE month = ?', [month])
  await db.execute('DELETE FROM budget_months WHERE month = ?', [month])
}

export async function saveLine(db: Db, line: Omit<BudgetLine, 'id'> & { id?: string }): Promise<string> {
  if (line.id) {
    await db.execute(
      `UPDATE budget_lines SET kind = ?, name = ?, amount_cents = ?, recurring = ?, position = ?, category_id = ?, installment_current = ?, installment_total = ?, source_id = ?, source_key = ?, grupo = ? WHERE id = ?`,
      [line.kind, line.name, line.amountCents, line.recurring ? 1 : 0, line.position, line.categoryId, line.installmentCurrent, line.installmentTotal, line.sourceId, line.sourceKey, line.kind === 'saida' ? line.grupo ?? 'fixo' : null, line.id],
    )
    return line.id
  }
  await db.execute('INSERT INTO budget_months (month) VALUES (?) ON CONFLICT DO NOTHING', [line.month])
  const [{ next }] = await db.select<{ next: number }>('SELECT COALESCE(MAX(position) + 1, 0) AS next FROM budget_lines WHERE month = ?', [line.month])
  const id = crypto.randomUUID()
  await insertLine(db, id, { ...line, position: next })
  return id
}

export async function deleteLine(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM budget_lines WHERE id = ?', [id])
}

export async function saveReservaLinks(db: Db, links: Record<string, string[]>): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('orcamento.reservaLinks', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(links)])
}

export async function saveReservas(db: Db, keys: string[]): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('orcamento.reservas', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(keys)])
}

export async function saveFixedCategories(db: Db, ids: string[]): Promise<void> {
  await db.execute("INSERT INTO meta (key, value) VALUES ('orcamento.fixas', ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value", [JSON.stringify(ids)])
}

/** Grava as mudanças de meta valendo a partir de `month`; os meses anteriores continuam com o que tinham. */
export async function saveGoals(db: Db, month: Month, changes: { key: string; amountCents: Cents | null }[]): Promise<void> {
  for (const c of changes) await db.execute('INSERT INTO budget_goals (month, key, amount_cents) VALUES (?, ?, ?) ON CONFLICT (owner_id, month, key) DO UPDATE SET amount_cents = excluded.amount_cents', [month, c.key, c.amountCents])
}

export async function dismissSuggestion(db: Db, month: Month, key: string): Promise<void> {
  await db.execute('INSERT INTO budget_dismissals (month, key) VALUES (?, ?) ON CONFLICT DO NOTHING', [month, key])
}

export async function saveSource(db: Db, s: Omit<IncomeSource, 'id'> & { id?: string }): Promise<string> {
  const f = [s.name, s.kind, s.grossCents, s.proLaborePct, s.irpjPct, s.inssPct, s.contabilidadeCents, s.outrosCents, s.netCents, s.dependents, s.dasCents]
  if (s.id) {
    await db.execute('UPDATE income_sources SET name = ?, kind = ?, gross_cents = ?, pro_labore_pct = ?, irpj_pct = ?, inss_pct = ?, contabilidade_cents = ?, outros_cents = ?, net_cents = ?, dependents = ?, das_cents = ? WHERE id = ?', [...f, s.id])
    return s.id
  }
  const id = crypto.randomUUID()
  await db.execute('INSERT INTO income_sources (name, kind, gross_cents, pro_labore_pct, irpj_pct, inss_pct, contabilidade_cents, outros_cents, net_cents, dependents, das_cents, source_key, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...f, s.sourceKey, id])
  return id
}

// As linhas ligadas ficam com o último valor (FK ON DELETE SET NULL).
export async function deleteSource(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM income_sources WHERE id = ?', [id])
}

export interface PlanoData { overrides: PlanOverride[]; targets: Record<string, Cents> /* categoria → total que quer juntar */; potes: Record<string, Pote> /* categoria → pote */ }

const POTES_KEY = 'orcamento.potes'

function lerJson<T>(rows: { value: string }[], padrao: T, valida: (v: any) => T): T {
  try { return rows.length ? valida(JSON.parse(rows[0].value)) : padrao } catch { return padrao }
}

/** O que o plano automático precisa além do orçamento: os ajustes da pessoa e os objetivos (plan_kind e a sub vêm com as categorias, no gastosRepo). */
export async function loadPlano(db: Db): Promise<PlanoData> {
  const [overrides, targets, potes] = await Promise.all([
    db.select<Omit<PlanOverride, 'onlyMonth' | 'removed'> & { onlyMonth: number; removed: number }>(`SELECT key, from_month AS "fromMonth", only_month AS "onlyMonth", removed,
      amount_cents AS "amountCents", name, category_id AS "categoryId", bloco FROM budget_overrides ORDER BY from_month`),
    db.select<{ categoryId: string; targetCents: Cents | null }>('SELECT category_id AS "categoryId", target_cents AS "targetCents" FROM savings_goals'),
    db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [POTES_KEY]),
  ])
  return {
    overrides: overrides.map(o => ({ ...o, onlyMonth: !!o.onlyMonth, removed: !!o.removed })),
    targets: Object.fromEntries(targets.flatMap(t => (t.targetCents === null ? [] : [[t.categoryId, t.targetCents]]))),
    potes: lerJson<Record<string, Pote>>(potes, {}, v => Object.fromEntries(Object.entries(v).filter((e): e is [string, Pote] => (POTES as readonly unknown[]).includes(e[1])))),
  }
}

/** Grava o ajuste; o que vale "dali em diante" apaga os ajustes valendo de meses depois da mesma linha, senão eles o tampariam. */
export async function saveOverride(db: Db, o: PlanOverride): Promise<void> {
  if (!o.onlyMonth) await db.execute('DELETE FROM budget_overrides WHERE key = ? AND only_month = 0 AND from_month > ?', [o.key, o.fromMonth])
  await db.execute(`INSERT INTO budget_overrides (key, from_month, only_month, removed, amount_cents, name, category_id, bloco) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (owner_id, key, from_month, only_month) DO UPDATE SET removed = excluded.removed, amount_cents = excluded.amount_cents, name = excluded.name, category_id = excluded.category_id, bloco = excluded.bloco`,
    [o.key, o.fromMonth, o.onlyMonth ? 1 : 0, o.removed ? 1 : 0, o.amountCents, o.name, o.categoryId, o.bloco])
}

export async function deleteOverride(db: Db, o: Pick<PlanOverride, 'key' | 'fromMonth' | 'onlyMonth'>): Promise<void> {
  await db.execute('DELETE FROM budget_overrides WHERE key = ? AND from_month = ? AND only_month = ?', [o.key, o.fromMonth, o.onlyMonth ? 1 : 0])
}

/** "Voltar ao automático" (ver resetFrom): sem transação, como o resto do repo; parar no meio só deixa ajustes antigos valendo. */
export async function resetPlano(db: Db, r: { deleteFrom: Month; add: PlanOverride[] }): Promise<void> {
  await db.execute('DELETE FROM budget_overrides WHERE from_month >= ?', [r.deleteFrom])
  for (const o of r.add) await saveOverride(db, o)
}

/** Total que quer juntar no objetivo; null tira. */
export async function saveTarget(db: Db, categoryId: string, targetCents: Cents | null): Promise<void> {
  await db.execute('INSERT INTO savings_goals (category_id, target_cents) VALUES (?, ?) ON CONFLICT (owner_id, category_id) DO UPDATE SET target_cents = excluded.target_cents', [categoryId, targetCents])
}

export async function savePotes(db: Db, p: Record<string, Pote>): Promise<void> {
  await db.execute('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value', [POTES_KEY, JSON.stringify(p)])
}

export async function applySource(db: Db, sourceId: string, fromMonth: Month, amountCents: Cents): Promise<number> {
  return (await db.execute('UPDATE budget_lines SET amount_cents = ? WHERE source_id = ? AND month >= ?', [amountCents, sourceId, fromMonth])).rowsAffected
}
