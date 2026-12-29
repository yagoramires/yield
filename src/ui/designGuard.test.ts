import { expect, it } from 'vitest'

const fontes = import.meta.glob('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const doApp = Object.entries(fontes).filter(([f]) => !f.startsWith('/src/components/ui/'))
const RAW = /<(button|input|select|textarea|table|label|progress|dialog)[\s>]/
const ARBITRARIO = /\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|text|rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?|leading)-\[\d/
const SVG = /<svg[\s>]/
const viola = (re: RegExp) => doApp.filter(([, src]) => re.test(src)).map(([f]) => f).sort()

const PENDENTES_ELEMENTOS = new Set<string>([])
const PENDENTES_SVG = new Set<string>([])

// campo, select, data e abas têm 36px; campo mais baixo só em tabela, menu e edição dentro da linha
const CAMPO_BAIXO = /<Input\b.*\bh-[5-8]\b/
const COMPACTOS = ['Notas', 'Orcamento', 'carteira/Painel', 'categorias/CategoriaPanel', 'lancamentos/CategoryPicker', 'notas/NoteForm', 'notas/PdfImport', 'orcamento/PlanoBloco']
  .map(f => `/src/pages/${f}.tsx`)

it('campo mais baixo que o padrão só nos lugares compactos', () => expect(viola(CAMPO_BAIXO)).toEqual([...COMPACTOS].sort()))
it('sem valor arbitrário de espaçamento/tipografia', () => expect(viola(ARBITRARIO)).toEqual([]))
it('elemento HTML cru só nos pendentes, e todo pendente ainda viola', () => expect(viola(RAW)).toEqual([...PENDENTES_ELEMENTOS].sort()))
it('svg cru só nos pendentes', () => expect(viola(SVG)).toEqual([...PENDENTES_SVG].sort()))
it('a área que rola segura os textos sr-only (senão a janela inteira rola)', () => expect(fontes['/src/App.tsx']).toMatch(/<main className="relative [^"]*overflow-auto/))
