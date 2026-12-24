import { labelsOf, moduleOf, ROUTES } from './routes'

test('menu em grupos: Início · Gastos · Investimentos · Mais', () => {
  expect(ROUTES.map(g => g.page)).toEqual([null, 'Gastos', 'Investimentos', 'Mais'])
  expect(ROUTES[0].items.map(({ icon: _, ...i }) => i)).toEqual([{ route: 'orcamento', label: 'Início', module: 'orcamento' }])
  expect(ROUTES[1].items.map(i => [i.route, i.label])).toEqual([
    ['gastos-resumo', 'Resumo'], ['lancamentos', 'Lançamentos'], ['assinaturas', 'Assinaturas'], ['categorias', 'Categorias'],
  ])
  expect(ROUTES[2].items.map(i => i.label)).toEqual(['Resumo', 'Carteira', 'Notas', 'Proventos'])
  // Imposto de Renda (mês a mês + pré-declaração) é item próprio em Mais, ainda do módulo Investimentos
  expect(ROUTES[3].items.map(i => [i.route, i.label])).toEqual([['imposto', 'Imposto de Renda'], ['bens', 'Bens'], ['configuracoes', 'Configurações']])
  expect(moduleOf('imposto')).toBe('investimentos')
})

test('cada tela pertence a um módulo; Configurações a nenhum (fica sempre)', () => {
  expect([moduleOf('lancamentos'), moduleOf('orcamento'), moduleOf('carteira'), moduleOf('bens'), moduleOf('configuracoes')]).toEqual(['gastos', 'orcamento', 'investimentos', 'bens', null])
  expect(labelsOf('bens')).toEqual(['Bens'])
})
