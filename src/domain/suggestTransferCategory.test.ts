import { describe, expect, it } from 'vitest'
import type { Txn } from './records'
import { destinationKey, suggestTransferCategory } from './suggestTransferCategory'

const tx = (id: string, date: string, description: string): Txn => ({ id, accountId: 'c1', date, description, amountCents: -800000, pending: false, installment: null, operationType: null, fingerprint: `fp-${id}`, sourceKey: id })
const pix = (n: string) => `Transferência enviada pelo Pix - NOMAD PAGAMENTOS LTDA - 12.345.678/0001-${n} - Agência: 1 Conta: 2`

describe('suggestTransferCategory', () => {
  it('sugere a última categoria usada para o mesmo destino, marcada "última"', () => {
    const now = tx('n', '2026-12-15', pix('90'))
    const history = [tx('a', '2026-10-02', pix('90')), tx('b', '2026-11-03', pix('91')), now]
    const confirmed = (t: Txn) => ({ a: 'transferencia', b: 'investimento' } as Record<string, string>)[t.id] ?? null
    expect(suggestTransferCategory(now, history, confirmed, 'transferencia')).toEqual({ categoryId: 'investimento', last: true })
  })

  it('ignora o que não foi categorizado pela pessoa, outros destinos e lançamentos depois', () => {
    const now = tx('n', '2026-12-15', pix('90'))
    const history = [tx('a', '2026-10-02', pix('90')), tx('b', '2026-11-03', 'Pix enviado - Padaria Sol'), tx('c', '2026-12-20', pix('90')), now]
    const confirmed = (t: Txn) => (t.id === 'b' || t.id === 'c' ? 'lazer' : null)
    expect(suggestTransferCategory(now, history, confirmed, 'transferencia')).toEqual({ categoryId: 'transferencia', last: false })
    expect(suggestTransferCategory(now, history, confirmed, 'investimento')).toEqual({ categoryId: 'investimento', last: false })
  })

  it('a chave do destino é a contraparte, sem CNPJ, agência e números', () => {
    expect(destinationKey(pix('90'))).toBe(destinationKey(pix('11')))
    expect(destinationKey(pix('90'))).toContain('nomad')
    expect(destinationKey('CAIXINHA TURBO 123')).toBe('caixinha turbo')
  })
})
