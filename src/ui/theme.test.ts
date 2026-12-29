import { expect, test } from 'vitest'
import html from '../../index.html?raw'
import boot from '../../public/theme-boot.js?raw'
import sw from '../../public/sw.js?raw'
import { effectiveTheme, FUNDO, paletaValida, type ThemeMode } from './theme'

test('tema: "sistema" segue o macOS/Windows; claro e escuro ignoram', () => {
  expect(effectiveTheme('system', true)).toBe('light')
  expect(effectiveTheme('system', false)).toBe('dark')
  expect(effectiveTheme('light', false)).toBe('light')
  expect(effectiveTheme('dark', true)).toBe('dark')
})

test('paleta ausente ou desconhecida vira Névoa', () => {
  expect([null, '', 'roxo', 'LIMAO', 'nevoa'].map(paletaValida)).toEqual(Array(5).fill('nevoa'))
  expect(paletaValida('limao')).toBe('limao')
})

/** Roda o theme-boot.js com um aparelho falso e devolve o que ele pôs no <html> e na barra do navegador. */
function abrir(salvo: Record<string, string> | null, prefereClaro: boolean) {
  const dataset: Record<string, string> = {}
  let barra = ''
  const storage = { getItem: (k: string) => { if (!salvo) throw new Error('sem armazenamento'); return salvo[k] ?? null } }
  new Function('localStorage', 'matchMedia', 'document', boot)(storage, () => ({ matches: prefereClaro }), { documentElement: { dataset }, querySelector: () => ({ setAttribute: (_: string, cor: string) => { barra = cor } }) })
  return { ...dataset, barra }
}

test('theme-boot.js decide igual ao app, antes da primeira tela', () => {
  for (const paleta of [undefined, 'roxo', 'nevoa', 'limao']) for (const modo of [undefined, 'dark', 'light', 'system']) for (const claro of [true, false]) {
    const salvo = { ...(paleta && { 'yield.paleta': paleta }), ...(modo && { 'yield.tema': modo }) }
    const p = paletaValida(paleta ?? null), theme = effectiveTheme((modo ?? 'dark') as ThemeMode, claro)
    expect(abrir(salvo, claro)).toEqual({ paleta: p, theme, barra: FUNDO[p][theme] })
  }
  expect(abrir(null, true)).toEqual({ paleta: 'nevoa', theme: 'dark', barra: FUNDO.nevoa.dark })
})

test('quem tem o app instalado não recebe o theme-boot.js antigo do cache', () => {
  expect(html).toContain('src="/theme-boot.js?v=3"')
  expect(sw).not.toContain('yield-shell-v5')
})
