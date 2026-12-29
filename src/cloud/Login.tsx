import { useState, type FormEvent } from 'react'
import { authErrorText } from './session'
import { supabase } from './supabase'
import { Logo } from '../ui/Sidebar'
import { Button } from '@/components/ui/button'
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
    <main className="grid min-h-svh bg-background max-md:grid-rows-[auto_1fr] md:grid-cols-[minmax(0,10fr)_minmax(0,11fr)]">
      <div data-bloco className="flex flex-col justify-between gap-8 bg-bloco px-6 pt-[calc(env(safe-area-inset-top)+3rem)] pb-7 text-foreground md:p-12">
        <Logo className="text-3xl" />
        <div>
          <p className="max-w-md text-titulo leading-tight text-balance font-semibold tracking-tight md:text-4xl">Seu dinheiro do mês e seus investimentos, no mesmo lugar.</p>
          <p className="mt-4 text-sm text-muted-foreground">Só leitura: o yield nunca movimenta dinheiro.</p>
        </div>
      </div>
      <div className="flex justify-center px-6 pt-8 pb-10 md:items-center">
        <div className="flex w-full max-w-sm flex-col gap-4">
          <h1 className="text-kpi font-semibold tracking-tight">Entrar no yield</h1>
          {sentTo === null ? <>
            {!IS_TAURI && <>
              <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => void run(() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }))}>
                Entrar com Google
              </Button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">ou</div>
            </>}
            <form className="flex flex-col gap-3.5" onSubmit={sendCode}>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-email">E-mail</Label>
                <Input id="login-email" type="email" autoComplete="email" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <Button size="lg" disabled={busy}>Enviar código</Button>
            </form>
          </> : (
            <form className="flex flex-col gap-3.5" onSubmit={verify}>
              <p className="text-sm text-muted-foreground">Enviamos um código para {sentTo}.</p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-code">Código de 6 dígitos</Label>
                <Input id="login-code" className="tracking-widest tabular-nums" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
                  value={token} onChange={e => setToken(e.target.value.replace(/\D/g, ''))} />
              </div>
              <Button size="lg" disabled={busy}>Entrar</Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentTo(null); setError(null) }}>Trocar e-mail</Button>
            </form>
          )}
          {error && <div className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div>}
        </div>
      </div>
    </main>
  )
}
