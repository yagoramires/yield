import type { Db } from '../db/db'
import type { MODULES } from '../server/modules'
import { decode, encode } from './codec'

// Só o tipo dos módulos do servidor: nenhum código deles entra no bundle do app.
export type Remote<M> = { [K in keyof M]: M[K] extends (db: Db, ...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never }
type Modules = typeof MODULES
export type Api = { [mod in keyof Modules]: Remote<Modules[mod]> }
export type Invoke = (body: { owner: string; fn: string; args: string }) => Promise<string>

// `then` fica de fora: senão o api pareceria uma Promise para quem fizer `await` nele
const proxy = <T>(get: (k: string) => unknown) =>
  new Proxy({}, { get: (_, k) => (typeof k === 'string' && k !== 'then' ? get(k) : undefined) }) as T

const toError = (e: unknown) => {
  if (e instanceof Error) return e
  const msg = (e as { error?: unknown } | null)?.error
  return new Error(typeof msg === 'string' ? msg : String(e))
}

/** `api.gastosRepo.loadGastos()` roda `loadGastos(db)` na Edge Function `data`, com o `db` do dono `owner`. */
export function createApi(invoke: Invoke, owner: string): Api {
  const call = async (fn: string, args: unknown[]) => {
    let r: string
    try { r = await invoke({ owner, fn, args: encode(args) }) } catch (e) { throw toError(e) }
    return decode(r)
  }
  return proxy(mod => proxy(name => (...args: unknown[]) => call(`${mod}.${name}`, args)))
}
