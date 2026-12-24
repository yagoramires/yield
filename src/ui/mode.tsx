import { Gauge, Sparkles } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { supabase } from '../cloud/supabase'
import { Button } from '@/components/ui/button'

export type ViewMode = 'simples' | 'avancado'

// vale para quem entrou (profiles.mode), nunca para a pessoa que o gestor está vendo
let mode: ViewMode | null = null // null: o perfil ainda não respondeu
let who: string | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useViewMode = (): ViewMode | null => useSyncExternalStore(subscribe, () => mode)

/** Lê o modo de quem entrou, uma vez por login. */
export async function loadViewMode(userId: string): Promise<void> {
  who = userId
  mode = null; emit() // nada do login anterior vaza para este
  const { data, error } = await supabase.from('profiles').select('mode').eq('id', userId).maybeSingle()
  if (error) { console.error('Não foi possível ler o modo de uso:', error.message); if (who === userId) { mode = 'simples'; emit() } return }
  if (who === userId) { mode = data?.mode === 'avancado' ? 'avancado' : 'simples'; emit() }
}

/** Atualiza na hora e desfaz se o servidor recusar. */
export async function setViewMode(next: ViewMode): Promise<void> {
  const prev = mode
  const user = who
  if (!user || !prev || next === prev) return
  mode = next; emit()
  const { error } = await supabase.from('profiles').update({ mode: next }).eq('id', user)
  if (error) { console.error('Não foi possível salvar o modo de uso:', error.message); if (who === user && mode === next) { mode = prev; emit() } }
}

/** Botão do menu: alterna simples ↔ avançado; o ícone mostra o modo atual. */
export function ModeToggle() {
  const m = useViewMode()
  const Icon = m === 'avancado' ? Gauge : Sparkles
  const label = m === 'avancado' ? 'Modo avançado (trocar para o modo simples)' : 'Modo simples (trocar para o modo avançado)'
  return <Button variant="ghost" size="icon-sm" disabled={!m} aria-label={label} title={label} onClick={() => void setViewMode(m === 'avancado' ? 'simples' : 'avancado')}><Icon aria-hidden /></Button>
}
