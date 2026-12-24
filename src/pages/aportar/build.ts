import type { ClassKey } from '../carteira/build'

/** Meta sem posição vira "não alocado"; posição sem meta não recebe mais aporte. */
export function avisosPerfil(metas: Partial<Record<ClassKey, number>>, classes: ClassKey[]): { semPosicao: ClassKey[]; semMeta: ClassKey[] } {
  return {
    semPosicao: (Object.keys(metas) as ClassKey[]).filter(k => metas[k]! > 0 && !classes.includes(k)),
    semMeta: classes.filter(k => !metas[k]),
  }
}
