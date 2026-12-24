import { setOnboarding } from '../../onboarding/state'
import { Button } from '@/components/ui/button'

/** Atalhos para refazer o setup inicial e rever o tour. */
export function Perfil() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={() => setOnboarding({ setup: 0 })}>Refazer setup inicial</Button>
      <Button size="sm" variant="outline" onClick={() => setOnboarding({ tour: true })}>Rever tour</Button>
    </div>
  )
}
