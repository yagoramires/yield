import { useSyncExternalStore } from 'react'
import { scoped } from '../profiles/active'
import { IS_PHONE } from '../phone/phone'

/** Escolhas da IA local. São de cada perfil, nesta máquina (o modelo baixado mora nela), por isso ficam fora do banco e do backup. */
/** `off`: null enquanto a pessoa não respondeu se quer usar IA (o app pergunta na abertura). */
export interface AiSettings { modelId: string | null; tokS: number | null; off: boolean | null }

const KEY = scoped('yield.ia')
const DEFAULT: AiSettings = { modelId: null, tokS: null, off: null }
// pelo celular a IA fica desligada: os comandos ai_* não passam pelo relay (o modelo roda no computador)
let current: AiSettings = IS_PHONE ? { ...DEFAULT, off: true } : (() => { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULT } })()
const listeners = new Set<() => void>()

export const getAiSettings = (): AiSettings => current

export function setAiSettings(patch: Partial<AiSettings>) {
  current = { ...current, ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(current)) } catch { /* sem storage: vale só nesta sessão */ }
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useAiSettings = (): AiSettings => useSyncExternalStore(subscribe, () => current)
