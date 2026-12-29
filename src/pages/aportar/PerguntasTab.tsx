import { useState, type FormEvent } from 'react'
import { MoreHorizontal, Plus } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PERGUNTAS_PADRAO, type Modelo, type Pergunta } from '../../domain/diagrama'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'
import { novaPerguntaId, validarPergunta } from './build'

type Form = { id: string | null; criterio: string; texto: string } // id null = pergunta nova

/** As perguntas de sim ou não que dão a nota de cada ativo. */
export function PerguntasTab() {
  const { data, api, reload } = useData()
  const [modelo, setModelo] = useState<Modelo>('acoes')
  const [form, setForm] = useState<Form | null>(null)
  const [restaurar, setRestaurar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false) // cada gravação leva a lista inteira: uma por vez
  const perguntas = data.perguntas[modelo]
  const nomeModelo = modelo === 'acoes' ? 'Ações' : 'FII'

  const save = async (lista: Pergunta[]) => {
    setError(null)
    setBusy(true)
    try {
      await api.repo.savePerguntas({ ...data.perguntas, [modelo]: lista })
      await reload()
      setForm(null)
    } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
    finally { setBusy(false) }
  }
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (!form) return
    let campos
    try { campos = validarPergunta(form) } catch (e) { return setError(errText(e)) }
    void save(form.id === null
      ? [...perguntas, { id: novaPerguntaId(modelo, perguntas), ...campos }]
      : perguntas.map(q => q.id === form.id ? { id: q.id, ...campos } : q))
  }
  const abrir = (f: Form | null) => { setError(null); setForm(f) }

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <ToggleGroup type="single" variant="outline" aria-label="Modelo de perguntas" value={modelo} onValueChange={v => { if (v) { setError(null); setModelo(v as Modelo) } }}>
          <ToggleGroupItem value="acoes" className="h-7.5">Ações</ToggleGroupItem>
          <ToggleGroupItem value="fii" className="h-7.5">FII</ToggleGroupItem>
        </ToggleGroup>
        <p className="min-w-44 flex-1 text-xs text-muted-foreground">Cada “sim” soma um ponto na nota do ativo e cada “não” tira um.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setRestaurar(true)}>Restaurar padrões</Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => abrir({ id: null, criterio: '', texto: '' })}><Plus />Adicionar</Button>
        </div>
      </div>

      {error && !form && <p className="text-sm text-destructive" role="alert">{error}</p>}

      <Card className="gap-0 divide-y">
        {!perguntas.length && <p className="py-3 text-sm text-muted-foreground">Nenhuma pergunta neste modelo.</p>}
        {perguntas.map((q, i) => (
          <div key={q.id} className="flex items-start gap-3.5 py-3 first:pt-0 last:pb-0">
            <span className="w-5.5 shrink-0 text-sm font-semibold text-muted-foreground tabular-nums" aria-hidden>{i + 1}</span>
            <div className="min-w-0 flex-1 break-words">
              <b className="text-sm font-semibold text-foreground">{q.criterio}</b>
              <p className="text-sm text-muted-foreground">{q.texto}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" disabled={busy} aria-label={`Ações de ${q.criterio}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => abrir({ ...q })}>Editar</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => void save(perguntas.filter(x => x.id !== q.id))}>Remover</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </Card>

      <Dialog open={form !== null} onOpenChange={o => !o && abrir(null)}>
        {form && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{form.id === null ? 'Adicionar pergunta' : 'Editar pergunta'}</DialogTitle>
              <DialogDescription>Uma pergunta de sim ou não para {nomeModelo}. "Sim" soma um ponto na nota.</DialogDescription>
            </DialogHeader>
            <form className="grid gap-3" onSubmit={submit}>
              <div className="grid gap-1.5">
                <Label htmlFor="pergunta-criterio">Critério</Label>
                <Input id="pergunta-criterio" placeholder="Dívida" value={form.criterio} onChange={e => { setError(null); setForm({ ...form, criterio: e.target.value }) }} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pergunta-texto">Pergunta</Label>
                <Textarea id="pergunta-texto" value={form.texto} onChange={e => { setError(null); setForm({ ...form, texto: e.target.value }) }} />
              </div>
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
              <DialogFooter><Button type="button" variant="outline" onClick={() => abrir(null)}>Cancelar</Button><Button type="submit" disabled={busy}>Salvar</Button></DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      <AlertDialog open={restaurar} onOpenChange={setRestaurar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurar as perguntas de {nomeModelo}?</AlertDialogTitle>
            <AlertDialogDescription>As perguntas que você criou ou editou neste modelo são trocadas pelas padrão.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save(PERGUNTAS_PADRAO[modelo])}>Restaurar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
