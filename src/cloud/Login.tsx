import { useState, type FormEvent } from 'react'
import { errText } from '../domain/text'
import { supabase } from './supabase'

// No Tauri só o código: o Google bloqueia OAuth em webview, e o link mágico abriria no navegador.
const IS_TAURI = '__TAURI_INTERNALS__' in window

export function Login() {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(what: string, f: () => Promise<{ error: { message: string } | null }>): Promise<boolean> {
    setBusy(true); setError(null)
    try {
      const { error } = await f()
      if (error) setError(`${what}: ${error.message}`)
      return !error
    } catch (e) { setError(`${what}: ${errText(e)}`); return false } finally { setBusy(false) }
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    const to = email.trim()
    // shouldCreateUser false: só entra quem já tem conta (convite)
    if (await run('Não foi possível enviar o código', () => supabase.auth.signInWithOtp({ email: to, options: { shouldCreateUser: false } }))) { setSentTo(to); setToken('') }
  }

  // a sessão nova chega pelo useSession, que troca o Login pelo app
  const verify = (e: FormEvent) => {
    e.preventDefault()
    void run('Não foi possível entrar', () => supabase.auth.verifyOtp({ email: sentTo!, token: token.trim(), type: 'email' }))
  }

  return (
    <main className="profile-pick">
      <h1>Entrar no Yield</h1>
      {!IS_TAURI && (
        <button type="button" className="b" disabled={busy} onClick={() => void run('Não foi possível entrar com o Google', () => supabase.auth.signInWithOAuth({ provider: 'google' }))}>
          Entrar com Google
        </button>
      )}
      {sentTo === null ? (
        <form className="login" onSubmit={sendCode}>
          <label className="field">
            <span>E-mail</span>
            <input className="in" type="email" autoComplete="email" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <button className="b pri" disabled={busy}>Enviar código</button>
        </form>
      ) : (
        <form className="login" onSubmit={verify}>
          <div className="muted">Enviamos um código para {sentTo}.</div>
          <label className="field">
            <span>Código de 6 dígitos</span>
            <input className="in mono" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
              value={token} onChange={e => setToken(e.target.value.replace(/\D/g, ''))} />
          </label>
          <div className="btns">
            <button className="b pri" disabled={busy}>Entrar</button>
            <button type="button" className="b ghost" disabled={busy} onClick={() => { setSentTo(null); setError(null) }}>Trocar e-mail</button>
          </div>
        </form>
      )}
      {error && <div className="profile-err" role="alert">{error}</div>}
    </main>
  )
}
