const MAX_AGE_S = 600

/** A sessão nasceu de um código de e-mail digitado há menos de 10 minutos? Lê o `amr` do JWT sem conferir a assinatura: chame só depois do getUser. */
export function otpRecente(jwt: string, now = Date.now()): boolean {
  try {
    const { amr } = JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as { amr?: { method?: string; timestamp?: number }[] }
    // a renovação do token mantém o timestamp de quando a pessoa entrou
    return !!amr?.some(a => a.method === 'otp' && typeof a.timestamp === 'number' && now / 1000 - a.timestamp < MAX_AGE_S)
  } catch { return false }
}
