import { createAndSwitch } from './active'
import { ProfileForm } from './ProfileForm'
import type { Profile, ProfilesFile } from './profiles'

/** "Novo perfil", vazio. Restaurar um backup local saiu com o banco local. */
export function NewProfileModal({ profiles, save, onCancel }: { profiles: Profile[]; save(next: ProfilesFile): Promise<void>; onCancel(): void }) {
  return (
    <div className="modal-bg">
      <div className="modal profile-modal" role="dialog" aria-modal="true" aria-label="Novo perfil">
        <h2>Novo perfil</h2>
        <ProfileForm others={profiles} submitLabel="Criar perfil" onSubmit={v => createAndSwitch(profiles, v, save)} onCancel={onCancel} />
      </div>
    </div>
  )
}
