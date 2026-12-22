import { binanceSend, clearSecret, hasSecret, setSecret } from '../cloud/functions'
import type { BinanceSend } from './binance'

/** `null` sem chave salva; senão, o GET assinado na Edge Function com a chave do dono (a secret não chega ao navegador). */
export async function getBinanceSend(owner: string): Promise<BinanceSend | null> {
  return (await hasSecret(owner, 'binance')) ? binanceSend(owner) : null
}

export const hasBinanceCredentials = (owner: string) => hasSecret(owner, 'binance')

export async function setBinanceCredentials(owner: string, apiKey: string, secret: string): Promise<void> {
  const k = apiKey.trim()
  const s = secret.trim()
  if (!k || !s) throw new Error('Preencha a API Key e a Secret Key.')
  await setSecret(owner, 'binance', JSON.stringify({ apiKey: k, secret: s }))
}

export const clearBinanceCredentials = (owner: string) => clearSecret(owner, 'binance')
