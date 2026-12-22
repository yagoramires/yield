import { gestorOnly, moduleOf, ROUTES, SIMPLE_ROUTES, visibleRoutes } from './routes'

const routesOf = (g: ReturnType<typeof visibleRoutes>) => g.flatMap(p => p.items.map(i => i.route))

test('todas as subseções estão ativas, inclusive o Mês atual do orçamento', () => {
  const inv = ROUTES.find(p => p.page === 'Investimentos')!
  expect(inv.items.map(i => i.label)).toEqual(['Resumo', 'Carteira', 'Notas', 'Proventos', 'Imposto', 'Declaração IR'])
  expect(inv.items.every(i => !i.disabled)).toBe(true)
  const gastos = ROUTES.find(p => p.page === 'Últimos gastos')!
  expect(gastos.items.map(i => [i.route, i.label])).toEqual([
    ['gastos-resumo', 'Resumo'], ['lancamentos', 'Lançamentos'], ['assinaturas', 'Assinaturas'], ['categorias', 'Categorias'],
  ])
  expect(gastos.items.every(i => !i.disabled)).toBe(true)
  const orc = ROUTES.find(p => p.page === 'Orçamento mensal')!
  expect(orc.items.map(({ icon: _, ...i }) => i)).toEqual([{ route: 'orcamento', label: 'Mês atual', disabled: false }])
  expect(ROUTES.map(p => p.page)).not.toContain('Assistente')
  expect(ROUTES.at(-1)!.items[0]).toMatchObject({ route: 'configuracoes', label: 'Configurações' })
})

test('cada tela pertence a um módulo; Configurações a nenhum (fica sempre)', () => {
  expect([moduleOf('lancamentos'), moduleOf('orcamento'), moduleOf('carteira'), moduleOf('configuracoes')]).toEqual(['gastos', 'orcamento', 'investimentos', null])
})

it('Pessoas é só do gestor', () => {
  expect([gestorOnly('pessoas'), gestorOnly('configuracoes'), gestorOnly('orcamento')]).toEqual([true, false, false])
})

test('modo simples mostra só os 5 itens; avançado não tem assistente; gestor vê Pessoas nos dois', () => {
  expect(routesOf(visibleRoutes('simples', false)).sort()).toEqual([...SIMPLE_ROUTES].sort())
  expect(SIMPLE_ROUTES).toEqual(['inicio', 'lancamentos', 'orcamento', 'assinaturas', 'configuracoes'])
  expect(routesOf(visibleRoutes('avancado', false))).not.toContain('assistente')
  expect(routesOf(visibleRoutes('avancado', false))).not.toContain('pessoas')
  expect(routesOf(visibleRoutes('simples', true))).toContain('pessoas')
  expect(routesOf(visibleRoutes('avancado', true))).toContain('pessoas')
  expect(routesOf(ROUTES)[0]).toBe('inicio')
})
