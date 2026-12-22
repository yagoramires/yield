// JSON entre o app e a Edge Function `data`, preservando o que o JSON perde: Map, Set, Date, bigint e undefined.
// shortcut: um objeto do usuário com a chave `$t` seria lido como tipo especial; nenhum dado do app usa essa chave.
type Tagged = { $t?: string; v?: unknown }

export function encode(v: unknown): string {
  // `this[k]` e não `x`: o Date já chega aqui convertido pelo toJSON
  return JSON.stringify(v, function (this: Record<string, unknown>, k: string) {
    const o = this[k]
    if (o instanceof Map) return { $t: 'Map', v: [...o] }
    if (o instanceof Set) return { $t: 'Set', v: [...o] }
    if (o instanceof Date) return { $t: 'Date', v: o.getTime() }
    if (typeof o === 'bigint') return { $t: 'BigInt', v: String(o) }
    if (o === undefined) return { $t: 'undefined' }
    return o
  })
}

// Sem reviver do JSON.parse: devolver undefined ali apagaria a propriedade.
function revive(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(revive)
  if (x === null || typeof x !== 'object') return x
  const t = x as Tagged
  switch (t.$t) {
    case 'Map': return new Map(revive(t.v) as [unknown, unknown][])
    case 'Set': return new Set(revive(t.v) as unknown[])
    case 'Date': return new Date((t.v as number | null) ?? NaN)
    case 'BigInt': return BigInt(t.v as string)
    case 'undefined': return undefined
  }
  // fromEntries define a chave: `out[k] =` com k = '__proto__' trocaria o protótipo
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, revive(v)]))
}

export const decode = <T>(s: string): T => revive(JSON.parse(s)) as T
