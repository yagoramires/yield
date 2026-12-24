import { PERFIS } from '../../domain/perfis'
import { avisosPerfil } from './build'

test('avisosPerfil: meta sem posição e posição sem meta', () => {
  expect(avisosPerfil(PERFIS[2].metas, ['Ação', 'FII', 'ETF', 'renda_fixa'])).toEqual({ semPosicao: ['exterior', 'cripto'], semMeta: ['ETF'] })
})

test('avisosPerfil: meta 0 é o mesmo que sem meta', () => {
  expect(avisosPerfil({ FII: 0, cripto: 0 }, ['FII'])).toEqual({ semPosicao: [], semMeta: ['FII'] })
})
