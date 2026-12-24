import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

/** `undefined` até o primeiro evento do Auth (ainda lendo a sessão guardada); `null` é deslogado. */
export function useSession(): { userId: string; name: string; onboarded: boolean } | null | undefined {
  const [s, setS] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    // o primeiro evento (INITIAL_SESSION) traz a sessão guardada; depois, login, logout e renovação do token
    const { data } = supabase.auth.onAuthStateChange((_, next) => setS(next))
    return () => data.subscription.unsubscribe()
  }, [])
  const user = s?.user
  const userId = user?.id ?? null
  const name = String(user?.user_metadata.full_name ?? user?.user_metadata.name ?? user?.email ?? '')
  const onboarded = user?.user_metadata.yield_onboarded === true
  // a renovação do token troca a sessão a cada hora: o objeto só muda se mudar quem entrou
  const loading = s === undefined
  return useMemo(() => (loading ? undefined : userId ? { userId, name, onboarded } : null), [loading, userId, name, onboarded])
}

/** Erro do Supabase Auth (em inglês) para o texto do Login. */
export function authErrorText(e: { message?: string; code?: string }): string {
  const m = (e.message ?? '').toLowerCase()
  if (e.code === 'otp_disabled' || e.code === 'user_not_found' || m.includes('signups not allowed') || m.includes('user not found')) return 'Este e-mail não tem convite.'
  if (e.code === 'otp_expired' || m.includes('token has expired or is invalid')) return 'Código inválido ou expirado.'
  return 'Não foi possível entrar. Tente de novo.'
}
