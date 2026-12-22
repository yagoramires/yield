import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

export interface ActingOwner {
  owner: string // de quem são os dados na tela: quem entrou ou a pessoa que o gestor abriu
  ownerName: string
  isSelf: boolean
  isGestor: boolean // quem entrou tem conta de gestor (mostra a tela Pessoas)
  actAs(owner: string, name: string): void
  back(): void
}

const Ctx = createContext<ActingOwner | null>(null)

export function useActingOwner(): ActingOwner {
  const v = useContext(Ctx)
  if (!v) throw new Error('useActingOwner fora do ActingOwnerProvider')
  return v
}

/** `self`: quem entrou. O servidor confere a cada chamada se quem entrou pode ver os dados de `owner` (ele mesmo ou vínculo ativo). */
export function ActingOwnerProvider({ self, selfName, children }: { self: string; selfName: string; children: ReactNode }) {
  const [other, setOther] = useState<{ owner: string; name: string } | null>(null)
  const [isGestor, setIsGestor] = useState(false)
  useEffect(() => {
    void supabase.from('profiles').select('is_gestor').eq('id', self).maybeSingle().then(({ data }) => setIsGestor(!!data?.is_gestor))
  }, [self])
  const value = useMemo<ActingOwner>(() => ({
    owner: other?.owner ?? self, ownerName: other?.name ?? selfName, isSelf: !other, isGestor,
    actAs: (owner, name) => setOther(owner === self ? null : { owner, name }),
    back: () => setOther(null),
  }), [other, self, selfName, isGestor])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
