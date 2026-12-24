import { setTheme, useTheme, type ThemeMode } from '../../ui/theme'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const OPTIONS: [ThemeMode, string][] = [['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Sistema']]

/** Tema do app: claro, escuro ou igual ao do sistema (o mesmo do botão do menu). */
export function Aparencia() {
  const mode = useTheme()
  return (
    <ToggleGroup type="single" variant="outline" size="sm" aria-label="Tema" value={mode} onValueChange={v => { if (v) setTheme(v as ThemeMode) }}>
      {OPTIONS.map(([m, l]) => <ToggleGroupItem key={m} value={m} className="px-3 text-xs">{l}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}
