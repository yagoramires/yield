function literal(p: unknown): string {
  if (p === null || p === undefined) return 'NULL'
  if (typeof p === 'number') {
    if (!Number.isFinite(p)) throw new Error(`parâmetro numérico inválido: ${p}`)
    return String(p)
  }
  if (typeof p === 'boolean') return p ? '1' : '0'
  if (typeof p === 'bigint') return String(p)
  if (typeof p === 'string') return `'${p.replaceAll("'", "''")}'`
  throw new Error(`tipo de parâmetro não suportado: ${typeof p}`)
}

// Troca cada `?` fora de aspas e comentários pelo literal. Postgres tem standard_conforming_strings: só `'` precisa de escape.
export function inlineParams(sql: string, params: unknown[] = []): string {
  let out = ''
  let n = 0
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]
    let end = -1
    if (c === "'") {
      end = i + 1
      while (end < sql.length) {
        if (sql[end] === "'") {
          if (sql[end + 1] === "'") end++ // '' é aspa escapada
          else break
        }
        end++
      }
      end++
    } else if (c === '-' && sql[i + 1] === '-') {
      end = sql.indexOf('\n', i)
      end = end < 0 ? sql.length : end
    } else if (c === '/' && sql[i + 1] === '*') {
      end = sql.indexOf('*/', i + 2)
      end = end < 0 ? sql.length : end + 2
    }
    if (end >= 0) {
      out += sql.slice(i, end)
      i = end - 1
    } else if (c === '?') {
      if (n >= params.length) throw new Error('mais ? do que parâmetros')
      out += literal(params[n++])
    } else out += c
  }
  if (n !== params.length) throw new Error('mais parâmetros do que ?')
  return out
}
