import { Check, ChevronsUpDown, Lock, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { lockToPicker, switchTo } from './active'
import { NewProfileModal } from './NewProfileModal'
import { Avatar } from './ProfileAvatar'
import { useProfiles } from './Gate'
import { cn } from '@/lib/utils'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/** O perfil ativo no topo do menu; abre a lista para trocar, criar um perfil novo ou voltar à tela de escolha. */
export function ProfileSwitcher({ mini = false }: { mini?: boolean }) {
  const { profile, profiles, save, locks, hasPin } = useProfiles()
  const [creating, setCreating] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          data-tour="perfil"
          aria-label={mini ? `Perfil: ${profile.name}. Trocar perfil` : undefined}
          title={mini ? `Perfil: ${profile.name}` : undefined}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg bg-secondary p-1.5 text-left ring-1 ring-sidebar-border outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-sidebar-accent',
            mini && 'size-8 justify-center bg-transparent p-0 ring-0',
          )}
        >
          <Avatar profile={profile} size={mini ? 26 : 28} />
          {!mini && (
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-xs font-semibold text-foreground">{profile.name}</span>
              <span className="text-2xs text-muted-foreground">trocar perfil</span>
            </span>
          )}
          {!mini && <ChevronsUpDown className="size-3.5 text-muted-foreground" aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent side={mini ? 'right' : 'bottom'} align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-52" aria-label="Perfis">
          {profiles.map(p => (
            <DropdownMenuItem key={p.id} aria-current={p.id === profile.id ? 'true' : undefined} onSelect={() => { if (p.id !== profile.id) void switchTo(p.id) }}>
              <Avatar profile={p} size={22} /><span className="min-w-0 flex-1 truncate">{p.name}</span>
              {locks[p.id]?.hasPin && <Lock className="size-3" role="img" aria-label="com PIN" />}
              {p.id === profile.id && <Check aria-hidden />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-muted-foreground" onSelect={() => setCreating(true)}><Plus aria-hidden />Novo perfil</DropdownMenuItem>
          {(hasPin || profiles.length >= 2) && <DropdownMenuItem className="text-muted-foreground" onSelect={() => lockToPicker()}><Lock aria-hidden />Bloquear agora</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {creating && <NewProfileModal profiles={profiles} save={save} onCancel={() => { setCreating(false); trigger.current?.focus() }} />}
    </>
  )
}
