import { Avatar } from './ProfileAvatar'
import type { Profile } from './profiles'
import { Button } from '@/components/ui/button'

export function ForgotPin({ profile, onBack, onDelete }: { profile: Profile; onBack(): void; onDelete(): void }) {
  return (
    <div className="flex flex-col items-center gap-4.5">
      <Avatar profile={profile} size={64} />
      <div className="text-base font-semibold text-foreground">{profile.name}</div>
      <p className="m-0 max-w-95 text-center text-sm leading-normal text-muted-foreground">Sem o PIN, os dados deste perfil não têm como ser abertos, nem pelo Yield. Dá para apagar este perfil e, se você tiver um backup, criar um perfil novo em "Novo perfil" → "Restaurar de um backup".</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" size="sm" autoFocus onClick={onBack}>Voltar ao PIN</Button>
        <Button type="button" variant="destructive" size="sm" onClick={onDelete}>Apagar este perfil…</Button>
      </div>
    </div>
  )
}
