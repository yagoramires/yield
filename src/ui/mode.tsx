import { Gauge, Sparkles } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { supabase } from '../cloud/supabase'

export type ViewMode = 'simples' | 'avancado'

// vale para quem entrou (profiles.mode), nunca para a pessoa que o gestor está vendo
let mode: ViewMode = 'simples'
let who: string | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useViewMode = (): ViewMode => useSyncExternalStore(subscribe, () => mode)

/** Lê o modo de quem entrou, uma vez por login. */
export async function loadViewMode(userId: string): Promise<void> {
  who = userId
  const { data, error } = await supabase.from('profiles').select('mode').eq('id', userId).maybeSingle()
  if (error) return console.error('Não foi possível ler o modo de uso:', error.message)
  if (who === userId) { mode = data?.mode === 'avancado' ? 'avancado' : 'simples'; emit() }
}

/** Atualiza na hora e desfaz se o servidor recusar. */
export async function setViewMode(next: ViewMode): Promise<void> {
  const prev = mode
  if (!who || next === prev) return
  mode = next; emit()
  const { error } = await supabase.from('profiles').update({ mode: next }).eq('id', who)
  if (error) { console.error('Não foi possível salvar o modo de uso:', error.message); mode = prev; emit() }
}

/** Botão do menu: alterna simples ↔ avançado; o ícone mostra o modo atual. */
export function ModeToggle() {
  const m = useViewMode()
  const Icon = m === 'simples' ? Sparkles : Gauge
  const label = m === 'simples' ? 'Modo simples (trocar para o modo avançado)' : 'Modo avançado (trocar para o modo simples)'
  return <button className="icon-btn sq" aria-label={label} title={label} onClick={() => void setViewMode(m === 'simples' ? 'avancado' : 'simples')}><Icon size={14} aria-hidden /></button>
}
