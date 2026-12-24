import type { Trade } from './types'
import { valueByMonth } from './evolucao'

const trade = (o: Partial<Trade>): Trade => ({
  id: 't', noteId: 'n', seq: 1, broker: 'X', tradeDate: '2026-01-10', settleDate: '2026-01-12', side: 'C', assetType: 'Ação',
  ticker: 'AAAA3', qty: 10, priceCents: 1000, feesCents: 0, irrfCents: 0, ...o,
})

test('quantidade do fim do mês × fechamento; sem fechamento repete o último; sem nenhum usa o preço médio', () => {
  const trades = [trade({ id: 'a', noteId: 'n1' }), trade({ id: 'b', noteId: 'n2', tradeDate: '2026-03-05', side: 'V', qty: 4, priceCents: 1500 })]
  const closes = new Map([['AAAA3', new Map([['2026-02', 1200]])]])
  expect(valueByMonth(trades, [], closes, ['2025-12', '2026-01', '2026-02', '2026-03'])).toEqual([0, 10_000, 12_000, 7_200])
})
