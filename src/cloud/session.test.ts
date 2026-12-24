import { describe, expect, it } from 'vitest'
import { authErrorText } from './session'

describe('authErrorText', () => {
  it('e-mail sem conta vira "sem convite"', () => {
    expect(authErrorText({ message: 'Signups not allowed for otp', code: 'otp_disabled' })).toBe('Este e-mail não tem convite.')
    expect(authErrorText({ message: 'User not found', code: 'user_not_found' })).toBe('Este e-mail não tem convite.')
  })

  it('código errado ou vencido', () => {
    expect(authErrorText({ message: 'Token has expired or is invalid', code: 'otp_expired' })).toBe('Código inválido ou expirado.')
    expect(authErrorText({ message: 'Token has expired or is invalid' })).toBe('Código inválido ou expirado.')
  })

  it('o resto vira a mensagem genérica', () => {
    expect(authErrorText({ message: 'Failed to fetch' })).toBe('Não foi possível entrar. Tente de novo.')
    expect(authErrorText(new Error('x'))).toBe('Não foi possível entrar. Tente de novo.')
  })
})
