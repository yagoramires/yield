// Bloqueio do app neste aparelho: um PIN e, se a pessoa quiser, o Face ID ou a digital (WebAuthn).
// É uma trava de tela: não criptografa nada, só impede que quem pegou o celular desbloqueado abra o yield.
export const PIN_LENGTH = 4, MAX_TRIES = 5
/** Fora do app por mais que isso, pede para desbloquear de novo (menos: escolher um arquivo, copiar um código). */
export const AWAY_MS = 60_000

const KEY = 'yield.bloqueio'
interface Lock { userId: string; salt: string; hash: string; tries: number /* erradas seguidas */; cred: string | null /* passkey do Face ID */ }

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)))
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

/** O bloqueio de quem entrou; o de outra conta neste aparelho não vale. */
export function readLock(userId: string): Lock | null {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Lock | null; return l?.userId === userId ? l : null } catch { return null }
}
const write = (l: Lock) => localStorage.setItem(KEY, JSON.stringify(l))
export const removeLock = () => localStorage.removeItem(KEY)

async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: 300_000 }, key, 256))
}

export async function createLock(userId: string, pin: string): Promise<void> {
  const salt = b64(random(16))
  write({ userId, salt, hash: await hashPin(pin, salt), tries: 0, cred: null })
}

/** Confere o PIN; depois de `MAX_TRIES` erradas seguidas não aceita mais nenhum. */
export async function checkPin(userId: string, pin: string): Promise<boolean> {
  const l = readLock(userId)
  if (!l || l.tries >= MAX_TRIES) return false
  write({ ...l, tries: l.tries + 1 }) // conta antes de conferir: fechar o app no meio não devolve a tentativa
  if (await hashPin(pin, l.salt) !== l.hash) return false
  write({ ...l, tries: 0 })
  return true
}

export const bioName = () => (/iPhone/.test(navigator.userAgent) ? 'Face ID' : 'biometria')

export const bioAvailable = async (): Promise<boolean> => {
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false }
}

/** Cria a passkey do yield neste aparelho; o sistema pede o rosto ou a digital. Recusar lança erro. */
export async function enableBio(userId: string): Promise<void> {
  const c = await navigator.credentials.create({ publicKey: {
    challenge: random(32), rp: { name: 'yield' }, user: { id: random(16), name: 'Bloqueio do yield', displayName: 'Bloqueio do yield' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60_000,
  } }) as PublicKeyCredential | null
  const l = readLock(userId)
  if (!c || !l) throw new Error('sem passkey')
  write({ ...l, cred: b64(c.rawId) })
}
export function disableBio(userId: string): void { const l = readLock(userId); if (l) write({ ...l, cred: null }) }

/** Pede o Face ID ou a digital; false se a pessoa cancelou ou o navegador recusou (aí fica o PIN). */
export async function checkBio(userId: string): Promise<boolean> {
  const l = readLock(userId)
  if (!l?.cred) return false
  try {
    const c = await navigator.credentials.get({ publicKey: { challenge: random(32), allowCredentials: [{ type: 'public-key', id: bytes(l.cred) }], userVerification: 'required', timeout: 60_000 } }) as PublicKeyCredential | null
    if (!c || !verified((c.response as AuthenticatorAssertionResponse).authenticatorData)) return false
    write({ ...l, tries: 0 })
    return true
  } catch { return false }
}
/** O aparelho confirmou quem é a pessoa (rosto, digital ou senha dele), e não só que ela está ali. */
export const verified = (authData: ArrayBuffer): boolean => (new Uint8Array(authData)[32] & 0x04) !== 0
