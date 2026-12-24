import { Camera } from 'lucide-react'
import { useRef, useState } from 'react'
import { Avatar } from './ProfileAvatar'
import { cropAvatar } from './avatar'
import { PROFILE_COLORS, validateProfileName, type Profile } from './profiles'
import { errText } from '../domain/text'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

const COLOR_NAMES = ['Verde', 'Azul', 'Vermelho', 'Roxo', 'Turquesa', 'Amarelo']

interface Props {
  initial?: Profile
  others: Profile[]
  submitLabel: string
  onSubmit(v: { name: string; color: string; avatar: string | null }): Promise<void>
  /** Sem ele não há "Cancelar" (setup inicial: o perfil já existe). */
  onCancel?(): void
  /** Falso esconde os botões: quem envia é um botão de fora com `form={id}`. */
  actions?: boolean
  id?: string
  /** Falso onde o formulário já aparece aberto na tela (Configurações), para não roubar o foco ao entrar nela. */
  autoFocus?: boolean
}

export function ProfileForm({ initial, others, submitLabel, onSubmit, onCancel, autoFocus = true, actions = true, id }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? PROFILE_COLORS[0])
  const [avatar, setAvatar] = useState<string | null>(initial?.avatar ?? null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  async function pickPhoto(f: File | undefined) {
    if (!f) return
    setError(null)
    try { setAvatar(await cropAvatar(f)) } catch (e) { setError(errText(e)) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const invalid = validateProfileName(name, others)
    setNameError(invalid)
    if (invalid || busy) return
    setBusy(true)
    setError(null)
    try { await onSubmit({ name: name.trim(), color, avatar }) } catch (err) { setError(errText(err)); setBusy(false) }
  }

  return (
    <form id={id} className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5.5" onSubmit={e => void submit(e)} onKeyDown={e => { if (e.key === 'Escape') onCancel?.() }}>
      <div className="flex flex-col items-center gap-1">
        <Button type="button" variant="ghost" className="relative mb-1 h-auto cursor-pointer rounded-full p-0 hover:bg-transparent dark:hover:bg-transparent" tabIndex={-1} aria-hidden onClick={() => file.current?.click()}>
          <Avatar profile={{ name, color, avatar }} size={72} />
          <span className="absolute right-0 bottom-0 grid size-6 place-items-center rounded-full border-2 border-card bg-secondary text-foreground" aria-hidden><Camera className="size-3.5" /></span>
        </Button>
        <Input ref={file} type="file" accept="image/*" className="hidden" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
        <Button type="button" variant="ghost" size="sm" onClick={() => file.current?.click()}>Escolher foto…</Button>
        {avatar && <Button type="button" variant="ghost" size="sm" onClick={() => setAvatar(null)}>Remover foto</Button>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <Label className="grid gap-1.5 text-xs font-normal text-muted-foreground">
          Nome
          <Input className="h-8" autoFocus={autoFocus} maxLength={30} value={name} aria-invalid={nameError !== null} aria-describedby={nameError ? 'profile-name-err' : undefined}
            onChange={e => { setName(e.target.value); setNameError(null) }} />
        </Label>
        {nameError && <div id="profile-name-err" className="text-xs text-destructive" role="alert">{nameError}</div>}
        <RadioGroup className="flex flex-wrap gap-2.5" aria-label="Cor do perfil" name="profile-color" value={color} onValueChange={setColor}>
          {PROFILE_COLORS.map((c, i) => (
            <RadioGroupItem key={c} value={c} aria-label={COLOR_NAMES[i] ?? c} style={{ background: c }}
              className="size-7 border-0 ring-offset-2 ring-offset-card data-[state=checked]:ring-2 data-[state=checked]:ring-foreground dark:bg-transparent [&_svg]:fill-white [&_svg]:stroke-white" />
          ))}
        </RadioGroup>
        <div className="text-xs text-muted-foreground">Sem foto, o perfil usa a inicial sobre a cor.</div>
        {error && <div className="text-xs text-destructive" role="alert">{error}</div>}
        {actions && (
          <div className="flex justify-end gap-2">
            {onCancel && <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>}
            <Button type="submit" size="sm" disabled={busy}>{submitLabel}</Button>
          </div>
        )}
      </div>
    </form>
  )
}
