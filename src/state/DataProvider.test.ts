import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ActingOwnerContext, type ActingOwner } from '../cloud/actingOwner'
import { categorizer, DataProvider } from './DataProvider'
import type { GastosData } from '../db/gastosRepo'
import type { Account, Category, Txn } from '../domain/records'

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

it('Pix entre duas contas do app marcado como investimento vira transferência; aplicação de verdade continua investimento', () => {
  const conta = (id: string): Account => ({ id, source: 'pluggy', externalId: id, institution: id, name: id, kind: 'conta', number: null, itemId: null, lastSyncAt: null })
  const c = (id: string, countsAsSpending: boolean): Category => ({ id, name: id, countsAsSpending, builtin: true, icon: null, color: null })
  const t = (id: string, accountId: string, amountCents: number, description: string): Txn => ({ id, accountId, date: '2026-12-23', description, amountCents, pending: false, installment: null, operationType: null, fingerprint: id, sourceKey: id })
  const g: GastosData = { accounts: [conta('xp'), conta('nu')], categories: [c('investimento', false), c('transferencia', false)], rules: [], dismissed: [], pluggyItems: [], ownerNames: [], companyNames: [], ruleSuggestionsDismissed: [], canceledSubs: {},
    txns: [t('out', 'xp', -1000000, 'Pix enviado para mim'), t('in', 'nu', 1000000, 'Pix recebido de mim'), t('cdb', 'xp', -427519, 'OPERAÇÕES EM BOLSA')],
    overrides: { out: 'investimento', in: 'transferencia', cdb: 'investimento' } }
  const { categorize } = categorizer(g)
  expect(g.txns.map(x => categorize(x)?.id)).toEqual(['transferencia', 'transferencia', 'investimento'])
})
