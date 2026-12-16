// Aviso de "o banco mudou" entre o computador e os celulares, para as telas recarregarem sem F5.
const listeners = new Set<() => void>()
let reloadTimer: ReturnType<typeof setTimeout> | undefined
let broadcast: (() => void) | null = null

/** Outro aparelho gravou no banco: recarrega as telas, agrupando rajadas (uma importação grava centenas de linhas). */
export function remoteChanged() {
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => listeners.forEach(f => f()), 300)
}
export function onRemoteChange(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } }

/** Só o computador registra: é ele quem avisa os celulares. */
export const setBroadcast = (f: () => void) => { broadcast = f }
/** Este aparelho gravou no banco. */
export const wrote = () => broadcast?.()
