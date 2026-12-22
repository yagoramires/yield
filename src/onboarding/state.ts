import { useSyncExternalStore } from 'react'
const SETUP_KEY = 'yield.setup'
const DONE = 'done'

/** Setup inicial e tour do perfil aberto. `setup`: passo em que o wizard parou (null = não mostrar); `tour`: mostrar o tour agora. */
export interface Onboarding { setup: number | null; tour: boolean }

export const TOUR_KEY = 'yield.tour'
export const SETUP_STEPS = 3

const OFF: Onboarding = { setup: null, tour: false }
let uid: string | null = null
const key = (k: string) => `${k}@${uid}` // setup e tour são de quem entrou, não do aparelho

/**
 * Prepara as chaves de `userId` (uma vez por conta no aparelho): leva para ele o valor antigo, sem dono, de quem já usava;
 * conta que nunca abriu o app aqui começa no setup.
 * shortcut: "já usava" = existe `yield.route` e nenhuma conta tem setup guardado; trocar por uma marca no servidor se errar.
 */
export function migrateOnboarding(storage: Storage, userId: string) {
  const sk = `${SETUP_KEY}@${userId}`, tk = `${TOUR_KEY}@${userId}`
  if (storage.getItem(sk) !== null) return
  const legacy = storage.getItem(SETUP_KEY), legacyTour = storage.getItem(TOUR_KEY)
  const others = Array.from({ length: storage.length }, (_, i) => storage.key(i)).some(k => k?.startsWith(`${SETUP_KEY}@`))
  const usedBefore = legacy !== null || (!others && storage.getItem('yield.route') !== null)
  storage.setItem(sk, legacy ?? (usedBefore ? DONE : '0'))
  if (legacyTour !== null) storage.setItem(tk, legacyTour)
  storage.removeItem(SETUP_KEY); storage.removeItem(TOUR_KEY)
}

const read = (): Onboarding => {
  if (!uid) return OFF
  try {
    const s = localStorage.getItem(key(SETUP_KEY))
    const n = s === null ? NaN : Number(s)
    return { setup: Number.isInteger(n) && n >= 0 && n < SETUP_STEPS ? n : null, tour: localStorage.getItem(key(TOUR_KEY)) === 'pendente' }
  } catch { return OFF }
}

/** Chamado ao entrar (idempotente). Sem notificar: o App é remontado por conta e lê o valor novo. */
export function bindOnboarding(userId: string) {
  if (uid === userId) return
  uid = userId
  try { migrateOnboarding(localStorage, userId) } catch { /* sem storage: vale até fechar */ }
  current = read()
}

let current: Onboarding = OFF
const listeners = new Set<() => void>()
const write = (key: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v) } catch { /* sem storage: vale até fechar */ }
}

export function setOnboarding(patch: Partial<Onboarding>) {
  current = { ...current, ...patch }
  if ('setup' in patch) write(key(SETUP_KEY), patch.setup == null ? DONE : String(patch.setup))
  if ('tour' in patch) write(key(TOUR_KEY), patch.tour ? 'pendente' : null)
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useOnboarding = (): Onboarding => useSyncExternalStore(subscribe, () => current)
