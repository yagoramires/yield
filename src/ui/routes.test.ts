import { gestorOnly, labelsOf, moduleOf, ROUTES, routeAfterLoad, visibleRoutes } from './routes'

const routesOf = (g: ReturnType<typeof visibleRoutes>) => g.flatMap(p => p.items.map(i => i.route))

test('menu em grupos: Início · Gastos · Investimentos · Mais', () => {
  expect(ROUTES.map(g => g.page)).toEqual([null, 'Gastos', 'Investimentos', 'Mais'])
  expect(ROUTES[0].items.map(({ icon: _, ...i }) => i)).toEqual([{ route: 'inicio', label: 'Início', module: null }, { route: 'orcamento', label: 'Início', module: 'orcamento' }])
  expect(ROUTES[1].items.map(i => [i.route, i.label])).toEqual([
    ['gastos-resumo', 'Resumo'], ['lancamentos', 'Lançamentos'], ['assinaturas', 'Assinaturas'], ['categorias', 'Categorias'],
  ])
  expect(ROUTES[2].items.map(i => i.label)).toEqual(['Resumo', 'Carteira', 'Aportar', 'Notas', 'Proventos'])
  // Imposto de Renda (mês a mês + pré-declaração) é item próprio em Mais, ainda do módulo Investimentos
  expect(ROUTES[3].items.map(i => [i.route, i.label])).toEqual([['imposto', 'Imposto de Renda'], ['bens', 'Bens'], ['pessoas', 'Pessoas'], ['configuracoes', 'Configurações']])
  expect(moduleOf('imposto')).toBe('investimentos')
  expect(moduleOf('aportar')).toBe('investimentos')
})

test('cada tela pertence a um módulo; Configurações a nenhum (fica sempre)', () => {
  expect([moduleOf('lancamentos'), moduleOf('orcamento'), moduleOf('carteira'), moduleOf('bens'), moduleOf('configuracoes')]).toEqual(['gastos', 'orcamento', 'investimentos', 'bens', null])
  expect(labelsOf('bens')).toEqual(['Bens'])
})

it('Pessoas é só do gestor', () => {
  expect([gestorOnly('pessoas'), gestorOnly('configuracoes'), gestorOnly('orcamento')]).toEqual([true, false, false])
})

test('o menu é o mesmo nos dois modos, com o Orçamento como Início; Pessoas só para gestor', () => {
  expect(visibleRoutes(false)[0].items.map(i => i.label)).toEqual(['Início'])
  expect(routesOf(visibleRoutes(false))[0]).toBe('orcamento')
  expect(routesOf(visibleRoutes(false))).not.toContain('inicio')
  expect(routesOf(visibleRoutes(false))).not.toContain('pessoas')
  expect(routesOf(visibleRoutes(true))).toContain('pessoas')
  expect(routesOf(visibleRoutes(true))).toContain('pessoas')
})

test('redirecionamento só depois de saber modo e gestor', () => {
  const on = () => true
  expect(routeAfterLoad('bens', null, true, on)).toBeNull()
  expect(routeAfterLoad('bens', 'avancado', false, on)).toBeNull()
  expect(routeAfterLoad('bens', 'simples', false, on)).toBeNull()
  expect(routeAfterLoad('inicio', null, false, on)).toBeNull()
  expect(routeAfterLoad('inicio', 'avancado', false, on)).toBe('orcamento')
  expect(routeAfterLoad('inicio', 'simples', false, on)).toBe('orcamento')
  expect(routeAfterLoad('pessoas', 'avancado', null, on)).toBeNull()
  expect(routeAfterLoad('pessoas', 'simples', null, on)).toBeNull()
  expect(routeAfterLoad('pessoas', 'avancado', false, on)).toBe('orcamento')
  expect(routeAfterLoad('pessoas', 'avancado', true, on)).toBeNull()
  expect(routeAfterLoad('carteira', 'avancado', true, m => m !== 'investimentos')).toBe('orcamento')
})
