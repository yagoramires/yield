import { useModules } from '../../ui/prefs'
import { MODULES } from '../../ui/routes'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

/** Liga e desliga as abas do menu; os dados continuam guardados, só a tela some. Pelo menos um módulo fica ligado. */
export function Modulos() {
  const { enabled, toggle, disabled } = useModules()
  return (
    <Card className="gap-3 p-4">
      <h2 className="text-sm font-semibold text-foreground">Módulos <span className="font-normal text-muted-foreground">· quais abas aparecem no menu</span></h2>
      <div className="grid gap-2.5">
        {MODULES.map(m => {
          const on = enabled(m.key), last = on && disabled.length >= MODULES.length - 1
          return (
            <Label key={m.key} className="flex items-center justify-between gap-3 font-normal" title={last ? 'Pelo menos um módulo fica ligado' : undefined}>
              <span className="text-sm text-foreground">{m.label}<small className="ml-1.5 text-xs text-muted-foreground">{m.hint}</small></span>
              <Switch checked={on} disabled={last} onCheckedChange={() => toggle(m.key)} />
            </Label>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">Desligar só esconde a aba: nada é apagado, e a sincronização continua.</p>
    </Card>
  )
}
