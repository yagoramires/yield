import type { Db } from '../db/db'
import { PERGUNTAS_PADRAO } from '../domain/diagrama'
import { META_PADRAO_CENTS, TAXA_PADRAO } from '../domain/projecao'
import type { MODULES } from '../server/modules'
import { decode, encode } from './codec'

// Só o tipo dos módulos do servidor: nenhum código deles entra no bundle do app.
export type Remote<M> = { [K in keyof M]: M[K] extends (db: Db, ...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never }
type Modules = typeof MODULES
export type Api = { [mod in keyof Modules]: Remote<Modules[mod]> }
export type Invoke = (body: { owner: string; fn: string; args: string; system?: true }) => Promise<string>

// `then` fica de fora: senão o api pareceria uma Promise para quem fizer `await` nele
const proxy = <T>(get: (k: string) => unknown) =>
  new Proxy({}, { get: (_, k) => (typeof k === 'string' && k !== 'then' ? get(k) : undefined) }) as T

// corpo `{ error }` da função; fora isso, `message`/`msg` de outros JSON de erro (gateway, auth), senão o JSON inteiro
const toError = (e: unknown) => {
  if (e instanceof Error) return e
  const o = (e ?? {}) as { error?: unknown; message?: unknown; msg?: unknown }
  const msg = [o.error, o.message, o.msg].find(m => typeof m === 'string')
  return new Error(typeof msg === 'string' ? msg : typeof e === 'object' ? JSON.stringify(e) : String(e))
}

// a função `data` ainda sem o deploy novo responde sem estes campos: valem os vazios do repo
const PADRAO: Record<string, object> = {
  'repo.loadAll': { metasClasse: {}, perguntas: PERGUNTAS_PADRAO, respostas: {}, projecao: { metaCents: META_PADRAO_CENTS, taxaAnual: TAXA_PADRAO } },
  'orcamentoRepo.loadPlano': { potes: {} },
}

/**
 * `api.gastosRepo.loadGastos()` roda `loadGastos(db)` na Edge Function `data`, com o `db` do dono `owner`.
 * `system`: gravações automáticas (não de quem está na tela) saem sem "editado por".
 */
export function createApi(invoke: Invoke, owner: string, opts: { system?: boolean } = {}): Api {
  const call = async (fn: string, args: unknown[]) => {
    let r: string
    try { r = await invoke({ owner, fn, args: encode(args), ...(opts.system && { system: true as const }) }) } catch (e) { throw toError(e) }
    const out = decode(r)
    return PADRAO[fn] ? { ...PADRAO[fn], ...(out as object) } : out
  }
  return proxy(mod => proxy(name => (...args: unknown[]) => call(`${mod}.${name}`, args)))
}
