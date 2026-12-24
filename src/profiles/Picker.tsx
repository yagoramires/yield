import { Button } from '@/components/ui/button'
import { Lock, Plus } from 'lucide-react'
import { useState } from 'react'
import { markChosen, switchTo } from './active'
import { NewProfileModal } from './NewProfileModal'
import { Avatar } from './ProfileAvatar'
import type { PinInfo } from './pin'
import type { Profile, ProfilesFile } from './profiles'
import { saveProfiles } from './store'

const TILE = 'group h-auto w-24 cursor-pointer flex-col justify-start gap-2 border-0 bg-transparent p-0 text-base font-normal text-foreground shadow-none has-[>svg]:px-0 hover:bg-transparent hover:text-foreground focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent'
// o anel aparece ao passar o mouse ou com o foco do teclado
const RING = 'rounded-full border-2 border-transparent transition-colors group-hover:border-primary group-focus-visible:border-primary'

interface Props {
  profiles: Profile[]
  locks: Record<string, PinInfo>
  activeId: string
  onCreated(p: Profile): void
  /** O perfil ativo foi escolhido: o Gate segue para o app sem recarregar. */
  onEnter(): void
}

export function Picker({ profiles, locks, activeId, onCreated, onEnter }: Props) {
  const [creating, setCreating] = useState(false)

  function choose(p: Profile) {
    if (p.id === activeId) { markChosen(p.id); onEnter() } else void switchTo(p.id)
  }

  const save = async (next: ProfilesFile) => { await saveProfiles(next); onCreated(next.profiles[next.profiles.length - 1]) }

  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-5.5 p-6">
      <h1 className="m-0 text-xl font-semibold text-foreground">Quem está usando?</h1>
      <div className="flex flex-wrap justify-center gap-6.5">
        {profiles.map(p => (
          <Button key={p.id} type="button" variant="outline" className={TILE} onClick={() => choose(p)}>
            <span className={RING}><Avatar profile={p} size={76} /></span>
            <span className="max-w-full truncate font-semibold">{p.name}</span>
            {locks[p.id]?.hasPin && <Lock className="size-3.25 shrink-0 text-muted-foreground/70" role="img" aria-label="com PIN" />}
          </Button>
        ))}
        <Button type="button" variant="outline" className={TILE} onClick={() => setCreating(true)}>
          <span className={RING}><span className="grid size-19 place-items-center rounded-full border-2 border-dashed border-input bg-card text-muted-foreground"><Plus className="size-7" aria-hidden /></span></span>
          <span className="max-w-full truncate font-semibold text-muted-foreground">Novo perfil</span>
        </Button>
      </div>
      {creating && <NewProfileModal profiles={profiles} save={save} onCancel={() => setCreating(false)} />}
    </main>
  )
}
