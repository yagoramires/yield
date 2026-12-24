import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { Route } from '../ui/routes'
import { loadViewMode } from '../ui/mode'
import { Button } from '@/components/ui/button'
import { BANNER } from '../ui/Atualizacao'

export interface ActingOwner {
  owner: string // de quem são os dados na tela: quem entrou ou a pessoa que o gestor abriu
  ownerName: string
  isSelf: boolean
  names: Map<string, string> // id → nome dos perfis que posso ler (o gestor, para o selo "editado por")
  isGestor: boolean | null // quem entrou tem conta de gestor (mostra a tela Pessoas); null: ainda lendo
  actAs(owner: string, name: string): void
  back(): void
}

export const ActingOwnerContext = createContext<ActingOwner | null>(null)

export function useActingOwner(): ActingOwner {
  const v = useContext(ActingOwnerContext)
  if (!v) throw new Error('useActingOwner fora do ActingOwnerProvider')
  return v
}

/** `self`: quem entrou. O servidor confere a cada chamada se quem entrou pode ver os dados de `owner` (ele mesmo ou vínculo ativo). */
export function ActingOwnerProvider({ self, selfName, children }: { self: string; selfName: string; children: ReactNode }) {
  const [other, setOther] = useState<{ owner: string; name: string } | null>(null)
  const [isGestor, setIsGestor] = useState<boolean | null>(null)
  const [names, setNames] = useState(() => new Map<string, string>())
  useEffect(() => {
    void supabase.from('profiles').select('id, name').then(({ data }) => setNames(new Map((data ?? []).map(p => [p.id as string, p.name as string]))))
  }, [self])
  useEffect(() => { void loadViewMode(self) }, [self])
  useEffect(() => {
    void supabase.from('profiles').select('is_gestor').eq('id', self).maybeSingle().then(({ data, error }) => {
      if (error) console.error('Não foi possível ler se a conta é de gestor:', error.message) // sem a leitura, a tela Pessoas fica escondida
      setIsGestor(!!data?.is_gestor)
    })
  }, [self])
  const value = useMemo<ActingOwner>(() => ({
    owner: other?.owner ?? self, ownerName: other?.name ?? selfName, isSelf: !other, isGestor, names,
    actAs: (owner, name) => setOther(owner === self ? null : { owner, name }),
    back: () => setOther(null),
  }), [other, self, selfName, isGestor, names])
  return <ActingOwnerContext.Provider value={value}>{children}</ActingOwnerContext.Provider>
}

/** Trocar de dono remonta o app (o DataProvider recarrega tudo): a tela seguinte vai pelo storage, que é de onde a rota abre. */
export function openOn(route: Route) {
  try { localStorage.setItem('yield.route', route) } catch { /* sem storage, abre a de sempre */ }
}

/** Faixa "Vendo como": aparece também enquanto os dados da pessoa abrem ou quando falham, para o gestor nunca ficar preso. */
export function ViewingAs() {
  const { isSelf, ownerName, back } = useActingOwner()
  if (isSelf) return null
  return (
    <div className={BANNER} role="status">
      <b className="font-semibold text-foreground">Vendo como {ownerName}</b>
      <Button size="sm" variant="outline" onClick={() => { openOn('pessoas'); back() }}>Voltar para mim</Button>
    </div>
  )
}
