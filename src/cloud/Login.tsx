import { useState, type FormEvent } from 'react'
import { authErrorText } from './session'
import { supabase } from './supabase'
import { Logo } from '../ui/Sidebar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// No Tauri só o código: o Google bloqueia OAuth em webview, e o link mágico abriria no navegador.
const IS_TAURI = '__TAURI_INTERNALS__' in window

export function Login() {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(f: () => Promise<{ error: { message: string; code?: string } | null }>): Promise<boolean> {
    setBusy(true); setError(null)
    try {
      const { error } = await f()
      if (error) setError(authErrorText(error))
      return !error
    } catch (e) { setError(authErrorText(e as Error)); return false } finally { setBusy(false) }
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    const to = email.trim()
    // shouldCreateUser false: só entra quem já tem conta (convite)
    if (await run(() => supabase.auth.signInWithOtp({ email: to, options: { shouldCreateUser: false } }))) { setSentTo(to); setToken('') }
  }

  // a sessão nova chega pelo useSession, que troca o Login pelo app
  const verify = (e: FormEvent) => {
    e.preventDefault()
    void run(() => supabase.auth.verifyOtp({ email: sentTo!, token: token.trim(), type: 'email' }))
  }

  return (
    <main className="grid min-h-svh place-items-center bg-background p-4">
      <Card className="w-full max-w-sm gap-4 p-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <Logo />
          <h1 className="text-lg font-semibold text-foreground">Entrar no Yield</h1>
        </div>
        {!IS_TAURI && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }))}>
            Entrar com Google
          </Button>
        )}
        {sentTo === null ? (
          <form className="flex flex-col gap-3" onSubmit={sendCode}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">E-mail</Label>
              <Input id="login-email" type="email" autoComplete="email" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <Button disabled={busy}>Enviar código</Button>
          </form>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={verify}>
            <p className="text-sm text-muted-foreground">Enviamos um código para {sentTo}.</p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-code">Código de 6 dígitos</Label>
              <Input id="login-code" className="font-mono tabular-nums" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
                value={token} onChange={e => setToken(e.target.value.replace(/\D/g, ''))} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentTo(null); setError(null) }}>Trocar e-mail</Button>
              <Button disabled={busy}>Entrar</Button>
            </div>
          </form>
        )}
        {error && <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</div>}
      </Card>
    </main>
  )
}
