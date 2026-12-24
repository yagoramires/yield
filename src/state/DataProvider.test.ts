import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ActingOwnerContext, type ActingOwner } from '../cloud/actingOwner'
import { DataProvider } from './DataProvider'

// antes de os dados chegarem (e no erro, que cai no mesmo ramo), o gestor que abriu outra pessoa vê a faixa e pode voltar
const render = (o: Partial<ActingOwner>) => renderToStaticMarkup(createElement(ActingOwnerContext.Provider,
  { value: { owner: 'm', ownerName: 'Mãe', isSelf: false, isGestor: true, names: new Map(), actAs: () => {}, back: () => {}, ...o } }, createElement(DataProvider, null, 'app')))

it('abrindo os dados de outra pessoa: faixa com "Voltar para mim"', () => {
  const html = render({})
  expect(html).toContain('Abrindo dados…')
  expect(html).toContain('Vendo como Mãe')
  expect(html).toContain('Voltar para mim')
})

it('abrindo os próprios dados: sem faixa', () => {
  expect(render({ owner: 'g', ownerName: 'Gestor', isSelf: true })).not.toContain('Vendo como')
})
