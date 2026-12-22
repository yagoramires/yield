import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

export function useSession(): { userId: string; name: string } | null {
  const [s, setS] = useState<Session | null>(null)
  useEffect(() => {
    // o primeiro evento (INITIAL_SESSION) traz a sessão guardada; depois, login, logout e renovação do token
    const { data } = supabase.auth.onAuthStateChange((_, next) => setS(next))
    return () => data.subscription.unsubscribe()
  }, [])
  const user = s?.user
  const userId = user?.id ?? null
  const name = String(user?.user_metadata.full_name ?? user?.user_metadata.name ?? user?.email ?? '')
  // a renovação do token troca a sessão a cada hora: o objeto só muda se mudar quem entrou
  return useMemo(() => (userId ? { userId, name } : null), [userId, name])
}
