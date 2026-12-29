import { setPaleta, setTheme, usePaleta, useTheme, type Paleta, type ThemeMode } from '../../ui/theme'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const MODOS: [ThemeMode, string][] = [['light', 'Claro'], ['dark', 'Escuro'], ['system', 'Sistema']]
const TEMAS: [Paleta, string, string][] = [['nevoa', 'Névoa', ''], ['limao', 'Limão', 'o original']]

/** Resumo da linha fechada, ex.: "Névoa, escuro". */
export const useAparenciaResumo = () => {
  const paleta = usePaleta(), modo = useTheme()
  return `${TEMAS.find(t => t[0] === paleta)![1]}, ${MODOS.find(m => m[0] === modo)![1].toLowerCase()}`
}

/** Miniatura do app desenhada com os tokens do próprio tema, no modo atual. */
const Previa = ({ paleta }: { paleta: Paleta }) => (
  <span data-paleta={paleta} className="flex h-28 w-full overflow-hidden rounded-xl bg-background font-sans" aria-hidden>
    <span className="flex w-1/4 flex-col gap-1.5 bg-sidebar p-2">
      <span className="h-1.5 rounded-full bg-sidebar-primary" />
      {[1, 2, 3].map(n => <span key={n} className="h-1.5 rounded-full bg-sidebar-foreground/40" />)}
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-2 p-2.5">
      <span className="flex flex-1 items-start rounded-md border border-card-line bg-bloco px-2.5 py-2 text-xs font-semibold text-bloco-foreground">6.853,66</span>
      <span className="flex gap-2">
        {[1, 2].map(n => <span key={n} className="h-9 flex-1 rounded-md border border-card-line bg-card p-2"><span className="block h-1.5 w-1/2 rounded-full bg-primary" /></span>)}
      </span>
    </span>
  </span>
)

/** Tema (cores, letra e forma) e, separado, o modo claro ou escuro, que é o mesmo do botão do menu. */
export function Aparencia() {
  const paleta = usePaleta(), modo = useTheme()
  return (
    <div className="flex flex-col gap-5">
      <ToggleGroup type="single" spacing={3} aria-label="Tema" value={paleta} onValueChange={v => { if (v) setPaleta(v as Paleta) }} className="grid w-full max-w-2xl grid-cols-2 items-stretch">
        {TEMAS.map(([p, nome, resumo]) => (
          <ToggleGroupItem key={p} value={p} className="h-auto flex-col items-stretch justify-start gap-3 rounded-2xl p-1.5 text-left whitespace-normal ring-1 ring-border ring-inset hover:bg-transparent data-[state=on]:bg-transparent data-[state=on]:ring-2 data-[state=on]:ring-primary">
            <Previa paleta={p} />
            <span className="px-2.5 pb-2 text-sm font-semibold text-foreground">{nome}{resumo && <span className="ml-2 font-normal text-muted-foreground">{resumo}</span>}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-sm font-semibold">Claro ou escuro</h3><p className="text-xs text-muted-foreground">Vale para qualquer tema.</p></div>
        <ToggleGroup type="single" variant="outline" aria-label="Modo" value={modo} onValueChange={v => { if (v) setTheme(v as ThemeMode) }}>
          {MODOS.map(([m, l]) => <ToggleGroupItem key={m} value={m} className="h-7.5 px-3">{l}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
    </div>
  )
}
