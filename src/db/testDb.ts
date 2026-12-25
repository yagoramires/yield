import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { PGlite } from '@electric-sql/pglite'
import { decode, encode } from '../cloud/codec'
import { createApi, type Api } from '../cloud/remote'
import { MODULES } from '../server/modules'
import type { Db } from './db'
import { inlineParams } from './inline'

export type { Db }

export const TEST_OWNER = '00000000-0000-4000-8000-000000000001'

const MIGRATIONS = ['001_init.sql', '002_gastos.sql', '003_orcamento.sql', '004_fontes_renda.sql', '005_categoria_pluggy.sql', '006_categoria_visual.sql', '007_fonte_clt.sql', '008_cadastro_ir.sql', '009_renda_fixa_cripto.sql', '010_aportado_manual.sql', '011_etf_renda_fixa.sql', '012_aportado_cripto.sql', '013_fonte_mei.sql', '014_orcamento_blocos.sql', '015_metas.sql', '016_saldo_contas.sql', '017_investimentos_banco.sql', '018_ai_insights.sql', '019_bens.sql', '020_proventos_yahoo.sql', '021_segmento.sql', '022_segmento_refaz.sql'].map(f => readFileSync(new URL(`../../scripts/import-local/legacy-sql/${f}`, import.meta.url), 'utf8'))

const SCHEMA = ['20261221000000_schema.sql', '20261224000000_unique_imports.sql', '20261224000100_orcamento_auto.sql', '20261225000000_previdencia.sql', '20261226000000_data_compra.sql'].map(f => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8')).join('\n')

// O que o Supabase já tem antes das migrations: auth.users, os papéis e os grants padrão do schema public.
const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`

// Um PGlite com o schema por processo; cada teste usa um clone (subir o PGlite e o schema custa ~1 s).
let base: Promise<PGlite> | undefined
const template = () => base ??= (async () => {
  const pg = new PGlite()
  await pg.exec(SUPABASE_STUB)
  await pg.exec(SCHEMA)
  return pg
})()

// a produção roda com pg_safeupdate: UPDATE/DELETE sem WHERE falha
const SEM_WHERE = /^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*(?:UPDATE|DELETE)\b/i

/** Postgres em memória com o schema do Supabase. Cada chamada passa pelas RPCs como a Edge Function: RLS e grants valem. */
export async function createTestDb(owner = TEST_OWNER): Promise<Db> {
  const pg = await (await template()).clone()
  await pg.query('insert into auth.users (id) values ($1)', [owner])
  await pg.query('select public.yield_seed_categories($1)', [owner])
  const claims = JSON.stringify({ role: 'service_role', sub: owner })
  const rpc = <T>(fn: 'yield_select' | 'yield_execute', sql: string, params?: unknown[]) => pg.transaction(async tx => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims])
    await tx.exec('set local role service_role')
    return (await tx.query<{ r: T }>(`select public.${fn}($1, $2) as r`, [owner, inlineParams(sql, params)])).rows[0].r
  })
  return {
    select: <T>(sql: string, params?: unknown[]) => rpc<T[]>('yield_select', sql, params),
    execute: async (sql, params) => {
      if (SEM_WHERE.test(sql) && !/\bWHERE\b/i.test(sql)) throw new Error('UPDATE/DELETE sem WHERE (pg_safeupdate)')
      return { rowsAffected: await rpc<number>('yield_execute', sql, params) }
    },
    close: () => pg.close(),
  }
}

function wrap(d: DatabaseSync): Db {
  d.exec('PRAGMA foreign_keys = ON')
  const args = (p?: unknown[]) => (p ?? []) as SQLInputValue[]
  return {
    select: async <T>(sql: string, params?: unknown[]) => d.prepare(sql).all(...args(params)) as T[],
    execute: async (sql, params) => ({ rowsAffected: Number(d.prepare(sql).run(...args(params)).changes) }),
    close: async () => { d.close() },
  }
}

export const createRawDb = (path = ':memory:'): Db => wrap(new DatabaseSync(path))

/** SQLite com as migrations do app desktop; só para os testes do código que sai com a nuvem. */
export function createLegacySqliteDb(path = ':memory:'): Db {
  const d = new DatabaseSync(path)
  const hasMeta = d.prepare("SELECT 1 FROM sqlite_master WHERE name = 'meta'").get()
  const current = hasMeta ? Number((d.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value) : 0
  MIGRATIONS.slice(current).forEach(sql => d.exec(sql))
  return wrap(d)
}

export const tmpPath = (name: string): string => join(tmpdir(), `yield-${randomUUID()}-${name}`)

/** O `api` do app sobre um `Db` de teste, com a mesma ida e volta pelo codec que a Edge Function `data` faz. */
export const testApi = (db: Db): Api => createApi(async ({ fn, args }) => {
  const [mod, name] = fn.split('.')
  const f = (MODULES as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>)[mod][name]
  return encode(await f(db, ...decode<unknown[]>(args)))
}, TEST_OWNER)
