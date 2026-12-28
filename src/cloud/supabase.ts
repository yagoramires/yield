import { createClient, FunctionRegion } from '@supabase/supabase-js'
import type { Invoke } from './remote'

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
/** Build sem as VITE_SUPABASE_*: o main mostra o aviso em vez do app. */
export const configMissing = !url || !key
// sem a URL o createClient lança já no import e a tela fica em branco; o cliente inerte nunca é usado
// pkce: a volta do Google traz um código de uso único, e não os tokens da sessão no endereço
export const supabase = createClient(url || 'http://localhost', key || 'ausente', { auth: { flowType: 'pkce' } })

/** Chama a Edge Function `data` com o JWT da sessão, na região do banco: cada comando é uma ida e volta a ele. Erro HTTP rejeita com o `{ error }` do servidor. */
export const invokeData: Invoke = async body => {
  const { data, error } = await supabase.functions.invoke('data', { body, region: FunctionRegion.SaEast1 })
  if (error) {
    const res: unknown = error.context
    throw res instanceof Response ? await res.json().catch(() => error) : error
  }
  // a função responde application/json e o supabase-js já fez o JSON.parse (um id vira string solta); o codec quer o texto
  return JSON.stringify(data)
}
