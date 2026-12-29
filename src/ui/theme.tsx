import { Monitor, Moon, Sun } from 'lucide-react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'

export type ThemeMode = 'system' | 'light' | 'dark'

/** O tema que vale: "sistema" segue o claro/escuro do macOS ou do Windows. */
export const effectiveTheme = (mode: ThemeMode, prefersLight: boolean): 'light' | 'dark' => (mode === 'system' ? (prefersLight ? 'light' : 'dark') : mode)

/** As cores e formas do app. O modo (claro, escuro, sistema) é outra escolha, e vale para as duas. */
export type Paleta = 'nevoa' | 'limao'
export const paletaValida = (v: string | null): Paleta => (v === 'limao' ? 'limao' : 'nevoa')
/** O --background de cada tema (src/index.css), para a barra do navegador no celular. */
export const FUNDO: Record<Paleta, Record<'light' | 'dark', string>> = { nevoa: { light: '#f2f5fa', dark: '#0f131b' }, limao: { light: '#f3f4f1', dark: '#0b0c0d' } }
/** O --sidebar de cada tema: a barra de título da janela no Mac continua a cor do menu. */
export const BARRA_TITULO: typeof FUNDO = { nevoa: { light: '#12224f', dark: '#101c40' }, limao: { light: '#ffffff', dark: '#121315' } }

const KEY = 'yield.tema'
const PALETA_KEY = 'yield.paleta'
let paleta: Paleta = (() => { try { return paletaValida(localStorage.getItem(PALETA_KEY)) } catch { return 'nevoa' } })()
// começa no escuro (o visual de sempre); quem quiser escolhe claro ou "igual ao sistema"
let mode: ThemeMode = (() => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'system' ? v : 'dark' } catch { return 'dark' } })()
const listeners = new Set<() => void>()
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null
const apply = () => {
  if (typeof document === 'undefined') return
  const theme = effectiveTheme(mode, !!media?.matches)
  document.documentElement.dataset.theme = theme
  document.documentElement.dataset.paleta = paleta
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', FUNDO[paleta][theme])
  // janela no mesmo tema (null: segue o sistema); fora do Tauri (testes, navegador) não há janela
  if ('__TAURI_INTERNALS__' in window) {
    const w = getCurrentWindow()
    void w.setTheme(mode === 'system' ? null : mode).catch(e => console.warn('setTheme', e))
    void w.setBackgroundColor(BARRA_TITULO[paleta][theme]).catch(e => console.warn('setBackgroundColor', e))
  }
}
apply() // no import, antes da primeira tela: não pisca o tema errado
media?.addEventListener('change', apply)

export function setTheme(next: ThemeMode) {
  mode = next
  try { localStorage.setItem(KEY, next) } catch { /* sem storage: vale até fechar */ }
  apply()
  listeners.forEach(l => l())
}
export function setPaleta(next: Paleta) {
  paleta = next
  try { localStorage.setItem(PALETA_KEY, next) } catch { /* sem storage: vale até fechar */ }
  apply()
  listeners.forEach(l => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useTheme = (): ThemeMode => useSyncExternalStore(subscribe, () => mode)
export const usePaleta = (): Paleta => useSyncExternalStore(subscribe, () => paleta)

export const THEME_LABEL: Record<ThemeMode, string> = { system: 'Igual ao sistema', light: 'Claro', dark: 'Escuro' }
const NEXT: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' }

/** Botão do menu: alterna sistema → claro → escuro; o ícone mostra o modo atual. */
export function ThemeToggle() {
  const m = useTheme()
  const Icon = m === 'system' ? Monitor : m === 'light' ? Sun : Moon
  const label = `Tema: ${THEME_LABEL[m].toLowerCase()} (trocar para ${THEME_LABEL[NEXT[m]].toLowerCase()})`
  return <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => setTheme(NEXT[m])}><Icon aria-hidden /></Button>
}
