import { setOnboarding } from '../../onboarding/state'
import { SettingItem } from '@/components/SettingRow'
import { Button } from '@/components/ui/button'

/** Atalhos para refazer o setup inicial e rever o tour. */
export const Perfil = () => <>
  <SettingItem title="Setup inicial" sub="Escolher de novo o que acompanhar"><Button size="sm" variant="outline" onClick={() => setOnboarding({ setup: 0 })}>Refazer</Button></SettingItem>
  <SettingItem title="Tour pelo app" sub="Uma parada em cada área do menu"><Button size="sm" variant="outline" onClick={() => setOnboarding({ tour: true })}>Rever</Button></SettingItem>
</>
