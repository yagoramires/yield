import { describe, expect, it } from 'vitest'
import { CNPJ_CONHECIDOS, comConhecidos } from './cnpjConhecidos'
import { formatCnpj } from './declaracao'

describe('CNPJs conhecidos', () => {
  it('todos têm dígitos verificadores válidos e já vêm formatados', () => {
    for (const i of CNPJ_CONHECIDOS.values()) expect(formatCnpj(i.cnpj)).toBe(i.cnpj)
  })
  it('o cadastro da pessoa ganha da lista; a lista completa o resto', () => {
    const meu = { ticker: 'HGLG11', name: 'Meu nome', cnpj: '11.222.333/0001-81' }
    const m = comConhecidos(new Map([['HGLG11', meu]]))
    expect(m.get('HGLG11')).toBe(meu)
    expect(m.get('MXRF11')?.cnpj).toBe('97.521.225/0001-25')
    expect(m.has('PETR4')).toBe(false)
    expect(m.has('TRXF11')).toBe(false) // a confirmar: não preenche sozinho
  })
})
