import { useState } from 'react'
import { lockToPicker } from '../../profiles/active'
import { DeleteProfileDialog } from '../../profiles/DeleteProfileDialog'
import { useProfiles } from '../../profiles/Gate'
import { ProfileForm } from '../../profiles/ProfileForm'
import { useData } from '../../state/DataProvider'
import { CurrentPin, PinConfig } from './PinConfig'
import { setOnboarding } from '../../onboarding/state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** Nome, cor e foto do perfil aberto, o PIN e o botão de apagá-lo. */
export function Perfil() {
  const { profile, profiles, save, hasPin } = useProfiles()
  const { db } = useData()
  const [formKey, setFormKey] = useState(0) // remontar volta o formulário ao que está salvo
  const [deleting, setDeleting] = useState<false | 'pin' | true>(false) // com PIN, apagar daqui pede o PIN antes do diálogo
  const others = profiles.filter(p => p.id !== profile.id)

  const salvar = async (v: { name: string; color: string; avatar: string | null }) => {
    await save({ version: 1, profiles: profiles.map(p => (p.id === profile.id ? { ...p, ...v } : p)) })
    setFormKey(k => k + 1)
  }

  return (
    <Card className="gap-3 p-4">
      <ProfileForm key={formKey} initial={profile} others={others} submitLabel="Salvar" autoFocus={false} onSubmit={salvar} onCancel={() => setFormKey(k => k + 1)} />
      {/* um teclado de PIN por vez: os dois ouvem as teclas da janela */}
      {deleting !== 'pin' && <PinConfig />}
      <div className="mt-1 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setOnboarding({ setup: 0 })}>Refazer setup inicial</Button>
        <Button size="sm" variant="outline" onClick={() => setOnboarding({ tour: true })}>Rever tour</Button>
        <Button size="sm" variant="destructive" disabled={others.length === 0} title={others.length === 0 ? 'Pelo menos um perfil fica' : undefined} onClick={() => setDeleting(hasPin ? 'pin' : true)}>Apagar perfil…</Button>
      </div>
      {deleting === 'pin' && <CurrentPin profile={profile} title="Digite o PIN para apagar o perfil" onOk={() => setDeleting(true)} onCancel={() => setDeleting(false)} />}
      {deleting === true && <DeleteProfileDialog profile={profile} profiles={profiles} close={() => db.close()} onCancel={() => setDeleting(false)} onDeleted={next => lockToPicker(next.id)} />}
    </Card>
  )
}
