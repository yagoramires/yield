import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { ago, localStamp, SyncStatus, syncSummary } from './SyncStatus'

const app = vi.hoisted(() => ({ value: {} as unknown }))
vi.mock('../state/DataProvider', () => ({ useData: () => app.value }))

it('ago: agora, minutos, horas, ontem e data', () => {
  const now = Date.parse('2026-10-30T12:00:00Z')
  expect([null, '2026-10-30T11:59:40Z', '2026-10-30T11:15:00Z', '2026-10-30T07:00:00Z', '2026-10-29T10:00:00Z', '2026-10-20T10:00:00Z'].map(i => ago(i, now)))
    .toEqual(['nunca', 'agora', 'há 45 min', 'há 5 h', 'ontem', '20/10'])
})

it('localStamp mostra a hora local, não a do UTC gravado', () => {
  const d = new Date(2026, 9, 30, 14, 5) // 30/10 14:05 local
  expect(localStamp(d.toISOString())).toBe('30/10 às 14:05')
})

it('resumo de uma linha: a fonte mais desatualizada manda, erro e sincronizando têm prioridade', () => {
  const now = Date.parse('2026-10-30T12:00:00Z')
  const rows = [{ at: '2026-10-30T07:00:00Z' }, { at: '2026-10-30T11:49:00Z' }]
  expect(syncSummary(rows, false, now)).toBe('Sincronizado há 5 h')
  expect(syncSummary([...rows, { at: null }], false, now)).toBe('Sincronizado há 5 h') // fonte nunca lida não vira "nunca" para tudo
  expect(syncSummary([...rows, { at: rows[0].at, error: 'x' }], false, now)).toBe('Erro ao sincronizar')
  expect(syncSummary(rows, true, now)).toBe('Sincronizando…')
  expect(syncSummary([{ at: null }], false, now)).toBe('Ainda não sincronizado')
})

it('Binance sem chave não é erro: aparece "não conectada" enquanto há saldo guardado e some depois de removida', () => {
  const at = new Date().toISOString()
  const html = (qty: number, binance: { noKey: boolean; error: string | null }, mini = true) => {
    app.value = { data: { cryptoBalances: [{ asset: 'BTC', qty, fetchedAt: '2026-01-01T12:00:00Z' }], quotes: [] }, lastRefresh: { at }, refreshing: false,
      gastos: { data: { pluggyItems: [], accounts: [] }, syncing: false, lastSyncResult: null }, binance: { syncing: false, ...binance } }
    return renderToStaticMarkup(createElement(SyncStatus, { mini }))
  }
  expect(html(1, { noKey: true, error: null })).toContain('Binance: não conectada')
  expect(html(1, { noKey: true, error: null }, false)).toContain('Sincronizado agora') // a data velha do saldo não manda no resumo
  expect(html(0, { noKey: true, error: null })).not.toContain('Binance')
  expect(html(0, { noKey: false, error: null })).toContain('Binance: 01/01') // com chave e zerada, continua sendo lida
  expect(html(1, { noKey: false, error: 'chave inválida' })).toContain('Binance: erro (chave inválida)')
})
