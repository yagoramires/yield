import { createClient } from '@supabase/supabase-js'
import type { Invoke } from './remote'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

/** Chama a Edge Function `data` com o JWT da sessão. Erro HTTP rejeita com o `{ error }` do servidor. */
export const invokeData: Invoke = async body => {
  const { data, error } = await supabase.functions.invoke('data', { body })
  if (error) {
    const res: unknown = error.context
    throw res instanceof Response ? await res.json().catch(() => error) : error
  }
  // a função responde application/json e o supabase-js já fez o JSON.parse (um id vira string solta); o codec quer o texto
  return JSON.stringify(data)
}
