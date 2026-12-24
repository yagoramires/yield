import { clearSecret, hasSecret, setSecret } from '../cloud/functions'

// aqui só guardar e apagar: o /auth e a sync da Pluggy com estas credenciais rodam no servidor (Task 8)
export const hasPluggyCredentials = (owner: string) => hasSecret(owner, 'pluggy')

export async function setPluggyCredentials(owner: string, clientId: string, clientSecret: string): Promise<void> {
  const id = clientId.trim()
  const secret = clientSecret.trim()
  if (!id || !secret) throw new Error('Preencha o Client ID e o Client Secret.')
  await setSecret(owner, 'pluggy', JSON.stringify({ clientId: id, clientSecret: secret }))
}

export const clearPluggyCredentials = (owner: string) => clearSecret(owner, 'pluggy')
