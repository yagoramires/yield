import { describe, expect, it } from 'vitest'
import { personCard } from './pessoa'
import { goalsFor, GOAL_VARIAVEIS } from './orcamento'
import type { Category, Txn } from './records'

const mercado: Category = { id: 'mercado', name: 'Mercado', countsAsSpending: true, builtin: true, icon: null, color: null }
const txn = (o: Partial<Txn>): Txn => ({ id: 't', accountId: 'c1', date: '2026-03-10', description: 'MERCADO', amountCents: -1000, pending: false, installment: null, operationType: null, fingerprint: 'fp', sourceKey: 's', ...o })
const base = { lines: [], txns: [txn({ amountCents: -120_000 })], cat: () => mercado, month: '2026-03', lastSync: '2026-03-15T10:00:00Z' }

describe('personCard', () => {
  it('meta de 1.000 e real de 1.200 no Mercado: estourou e a sobra é −200', () => {
    expect(personCard({ ...base, goals: new Map([['cat:mercado', 100_000]]) })).toEqual({ sobraCents: -20_000, estouradas: ['mercado'], lastSync: '2026-03-15T10:00:00Z' })
  })

  it('sem metas, sem sobra', () => {
    expect(personCard({ ...base, goals: new Map(), lastSync: null })).toEqual({ sobraCents: null, estouradas: [], lastSync: null })
  })

  it('com limite total dos variáveis, a sobra é o limite menos o gasto (igual ao Orçamento)', () => {
    expect(personCard({ ...base, goals: new Map([[GOAL_VARIAVEIS, 150_000]]) }).sobraCents).toBe(30_000)
  })

  it('mês atual sem linha de orçamento: sem metas, sem sobra', () => {
    const goals = goalsFor([{ month: '2026-02', key: 'cat:mercado', amountCents: 100_000 }], ['2026-02'], '2026-03', [mercado])
    expect(personCard({ ...base, goals }).sobraCents).toBeNull()
  })
})
