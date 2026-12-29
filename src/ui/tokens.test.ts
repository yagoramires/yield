import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { classVar } from '../pages/carteira/build'
import { RECEITA, SEM_CATEGORIA, TINT, tom } from './palette'
import { BARRA_TITULO, FUNDO } from './theme'

const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8') // com ?raw o vitest devolve CSS vazio

type Tokens = Record<string, string>
type Rgb = [number, number, number]

/** Os tokens da regra cujo seletor começa em `inicio`. */
function regra(inicio: string): Tokens {
  const i = css.indexOf(`\n${inicio}`)
  if (i < 0) throw new Error(`regra não encontrada: ${inicio}`)
  const corpo = css.slice(css.indexOf('{', i) + 1, css.indexOf('\n}', i))
  return Object.fromEntries([...corpo.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2]]))
}
const ESCOPO = regra(':root,\n[data-paleta="nevoa"],'), TOM = regra(':root:not([data-paleta="limao"]),\n[data-paleta="nevoa"]')
const nevoaEscuro = { ...ESCOPO, ...regra(':root,\n[data-paleta="nevoa"] {'), ...TOM }
const nevoaClaro = { ...nevoaEscuro, ...regra(':root[data-theme="light"]:not([data-paleta="limao"]),') }
const limaoEscuro = regra('[data-paleta="limao"] {')
const limaoClaro = { ...limaoEscuro, ...regra('[data-theme="light"][data-paleta="limao"],') }
// bloco e menu do Névoa: o fundo vem do modo, o resto do escopo escuro
const bloco = (t: Tokens): Tokens => ({ ...t, ...ESCOPO, ...regra(':root:not([data-paleta="limao"]) [data-bloco]') })
const menu = (t: Tokens): Tokens => ({ ...t, ...ESCOPO, ...regra(':root:not([data-paleta="limao"]) [data-menu]') })

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) as Rgb
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gama = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const vezes = (m: number[][], v: number[]) => m.map(l => l.reduce((s, x, i) => s + x * v[i], 0)) as Rgb
const oklab = (c: Rgb) => vezes([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]],
  vezes([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], c.map(lin)).map(Math.cbrt))
const deOklab = (c: Rgb) => vezes([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.707614701]],
  vezes([[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.291485548]], c).map(v => v ** 3)).map(v => gama(Math.min(1, Math.max(0, v)))) as Rgb
const mistura = (a: Rgb, p: number, b: Rgb) => a.map((v, i) => v * p + b[i] * (1 - p)) as Rgb
const naOklab = (a: Rgb, p: number, b: Rgb) => deOklab(mistura(oklab(a), p, oklab(b)))
const luz = (c: Rgb) => { const [r, g, b] = c.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contraste = (a: Rgb, b: Rgb) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
/** O valor de um token como cor, seguindo os var() e as misturas. */
function cor(t: Tokens, nome: string): Rgb {
  const v = t[nome]
  if (!v) throw new Error(`token sem valor: ${nome}`)
  if (v.startsWith('#')) return hex(v)
  const mix = /^color-mix\(in (oklab|srgb), var\(--([\w-]+)\)(?: (\d+)%)?, var\(--([\w-]+)\)\)$/.exec(v)
  if (mix) return (mix[1] === 'oklab' ? naOklab : mistura)(cor(t, mix[2]), Number(mix[3] ?? 50) / 100, cor(t, mix[4]))
  return cor(t, /^var\(--([\w-]+)\)$/.exec(v)![1])
}
const pct = (t: Tokens, nome: string) => parseFloat(t[nome]) / 100

test('token novo entra nos dois temas: nada do Névoa vaza para o Limão', () => {
  expect(Object.keys(nevoaEscuro).filter(k => !/^(tom|cat)-/.test(k) && !(k in limaoEscuro))).toEqual([])
  expect(Object.keys(nevoaClaro).filter(k => !(k in nevoaEscuro))).toEqual([])
  expect(Object.keys(limaoClaro).filter(k => !(k in limaoEscuro))).toEqual([])
})

test('a barra do navegador usa o fundo de cada tema', () => {
  expect(FUNDO).toEqual({ nevoa: { light: nevoaClaro.background, dark: nevoaEscuro.background }, limao: { light: limaoClaro.background, dark: limaoEscuro.background } })
})

test('a barra de título da janela usa a cor do menu de cada tema', () => {
  expect(BARRA_TITULO).toEqual({ nevoa: { light: nevoaClaro.sidebar, dark: nevoaEscuro.sidebar }, limao: { light: limaoClaro.sidebar, dark: limaoEscuro.sidebar } })
})

const SUPERFICIES = ['background', 'card', 'popover', 'surface', 'secondary', 'accent']
const TEXTOS = ['foreground', 'muted-foreground', 'primary', 'destructive', 'pos', 'sav', 's-duvida']
/** Pares [nome, contraste] abaixo do mínimo. */
const abaixo = (pares: [string, number][], min: number) => pares.filter(([, c]) => c < min).map(([n, c]) => `${n}: ${c.toFixed(2)}`)

test.each([['claro', nevoaClaro], ['escuro', nevoaEscuro]] as const)('Névoa %s: todo texto com contraste de 4,5 ou mais', (_, t) => {
  const pares: [string, number][] = []
  for (const [onde, tk, fundos] of [['página', t, SUPERFICIES], ['bloco', bloco(t), ['bloco']], ['menu', menu(t), ['sidebar', 'sidebar-accent']]] as [string, Tokens, string[]][])
    for (const f of fundos) for (const x of TEXTOS) pares.push([`${onde}: ${x} em ${f}`, contraste(cor(tk, x), cor(tk, f))])
  for (const [x, f] of [['primary-foreground', 'primary'], ['destructive-foreground', 'destructive'], ['sidebar-accent-foreground', 'sidebar-accent'], ['sidebar-foreground', 'sidebar']])
    pares.push([`${x} em ${f}`, contraste(cor(t, x), cor(t, f))])
  for (const f of ['card', 'surface']) pares.push([`botão vermelho com o mouse em ${f}`, contraste(cor(t, 'destructive-foreground'), mistura(cor(t, 'destructive'), 0.9, cor(t, f)))])
  if (t.aviso.startsWith('#')) pares.push(['aviso na caixa', contraste(cor(t, 's-duvida'), cor(t, 'aviso'))], ['texto na caixa', contraste(cor(t, 'foreground'), cor(t, 'aviso'))])
  // as outras caixas: 10% da própria cor sobre a página
  for (const x of ['primary', 'destructive', 'pos', 'sav']) for (const f of ['background', 'card'])
    pares.push([`aviso ${x} em ${f}`, contraste(cor(t, x), mistura(cor(t, x), 0.1, cor(t, f)))])
  expect(abaixo(pares, 4.5)).toEqual([])
})

test.each([['claro', nevoaClaro], ['escuro', nevoaEscuro]] as const)('Névoa %s: ícones legíveis e barras visíveis, também no bloco', (_, t) => {
  const traco: [string, number][] = [], barra: [string, number][] = []
  for (const [onde, tk, f] of [['card', t, 'card'], ['página', t, 'background'], ['bloco', bloco(t), 'bloco']] as [string, Tokens, string][]) for (const nome of Object.keys(TOM)) {
    const c = cor(tk, nome), com = cor(tk, 'ico-mistura'), fundo = cor(tk, f)
    traco.push([`${onde} ${nome}`, contraste(naOklab(c, pct(tk, 'ico-traco'), com), mistura(c, pct(tk, 'ico-fundo'), fundo))])
    barra.push([`${onde} ${nome}`, contraste(naOklab(c, pct(tk, 'ico-barra'), com), fundo)])
  }
  expect(abaixo(traco, 4.5)).toEqual([])
  expect(abaixo(barra, 3)).toEqual([])
  const classes = Object.keys(t).filter(k => /^(cls|chart)-/.test(k))
  expect(abaixo(classes.flatMap(k => [[`card ${k}`, contraste(cor(t, k), cor(t, 'card'))], [`bloco ${k}`, contraste(cor(bloco(t), k), cor(t, 'bloco'))]] as [string, number][]), 3)).toEqual([])
})

test('barra de vidro: legível sobre preto e sobre branco, mesmo sem o desfoque', () => {
  const rgba = (v: string) => { const m = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(v)!; return [[+m[1] / 255, +m[2] / 255, +m[3] / 255] as Rgb, +m[4]] as const }
  const pares: [string, number][] = []
  for (const [n, t] of [['névoa claro', nevoaClaro], ['névoa escuro', nevoaEscuro], ['limão claro', limaoClaro], ['limão escuro', limaoEscuro]] as [string, Tokens][]) for (const atras of ['#000000', '#ffffff']) {
    const [v, a] = rgba(t.vidro), [o, b] = rgba(t['vidro-ativo']), barra = mistura(v, a, hex(atras))
    pares.push([`${n} em ${atras}`, contraste(cor(t, 'vidro-foreground'), barra)], [`${n}, aberta, em ${atras}`, contraste(cor(t, 'vidro-ativo-foreground'), mistura(o, b, barra))])
  }
  expect(abaixo(pares, 4.5)).toEqual([])
})

test('cor de categoria: o seletor grava hexadecimal e só o desenho usa o tom do tema', () => {
  expect(Object.values(TINT).every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
  for (const [nome, c] of Object.entries(TINT)) {
    expect(tom(c)).toBe(`var(--tom-${nome}, ${c})`)
    expect(TOM[`tom-${nome}`]).toMatch(/^#/)
  }
  expect([tom(RECEITA), tom(SEM_CATEGORIA)]).toEqual([`var(--tom-verde, ${RECEITA})`, `var(--tom-areia, ${SEM_CATEGORIA})`])
  expect([tom('#123456'), tom('currentColor')]).toEqual(['#123456', 'currentColor'])
})

test('toda classe de investimento tem cor nos dois temas', () => {
  for (const k of ['Ação', 'FII', 'ETF', 'BDR', 'ETF RF', 'renda_fixa', 'previdencia', 'cripto', 'exterior', 'dolar', 'outro', 'desconhecida']) {
    const nome = /^var\(--([\w-]+)\)$/.exec(classVar(k))![1]
    for (const t of [nevoaClaro, nevoaEscuro, limaoClaro, limaoEscuro]) expect(cor(t, nome)).toHaveLength(3)
  }
})
