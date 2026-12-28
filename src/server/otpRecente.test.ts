import { expect, it } from 'vitest'
import { otpRecente } from './otpRecente'

const NOW = 1_800_000_000_000
const jwt = (claims: unknown) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`
const amr = (method: string, ageS: number) => jwt({ name: 'João ÿ?>', amr: [{ method, timestamp: NOW / 1000 - ageS }] })

it('só código de e-mail digitado há menos de 10 minutos vale', () => {
  expect(otpRecente(amr('otp', 5), NOW)).toBe(true)
  expect(otpRecente(amr('otp', 599), NOW)).toBe(true)
  expect(otpRecente(amr('otp', 600), NOW)).toBe(false)
  expect(otpRecente(amr('oauth', 5), NOW)).toBe(false)
  expect(otpRecente(amr('password', 5), NOW)).toBe(false)
})

it('token sem amr ou ilegível não vale', () => {
  for (const t of [jwt({}), jwt({ amr: 'otp' }), jwt({ amr: [{ method: 'otp' }] }), jwt(null), 'x', '']) expect(otpRecente(t, NOW)).toBe(false)
})
