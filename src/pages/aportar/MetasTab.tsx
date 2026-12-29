import { useState } from 'react'
import { StackedBar } from '@/components/StackedBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PERFIS } from '../../domain/perfis'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'
import { carteiraClasses, classTitle, classVar, type ClassKey } from '../carteira/build'
import { avisosPerfil, lerMetas } from './build'

type Metas = Partial<Record<ClassKey, number>>
type Draft = Partial<Record<ClassKey, string>>

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const toDraft = (m: Metas): Draft => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, String(v).replace('.', ',')]))
const resumo = (m: Metas) => (Object.entries(m) as [ClassKey, number][]).map(([k, v]) => `${classTitle(k)} ${num(v)}%`).join(' · ')
const nomes = (l: ClassKey[]) => l.map(classTitle).join(', ')

/** Perfis prontos e a % que se quer em cada classe. */
export function MetasTab() {
  const { data, api, derived, reload } = useData()
  const [edited, setEdited] = useState<Draft | null>(null) // null = mostrando o que está salvo
  const [perfil, setPerfil] = useState('') // modelo carregado e ainda não mexido
  const [error, setError] = useState<string | null>(null)

  const draft = edited ?? toDraft(data.metasClasse)
  const classes = carteiraClasses(derived.portfolio).map(c => c.key)
  const rows = [...new Set([...classes, ...Object.keys(data.metasClasse), ...Object.keys(draft)])] as ClassKey[]
  const { metas, soma, invalida, avisoSoma } = lerMetas(draft, rows)
  const preenchidas = Object.entries(metas) as [ClassKey, number][]
  const { semPosicao, semMeta } = avisosPerfil(metas, classes)

  const change = (next: Draft | null, de = '') => { setError(null); setEdited(next); setPerfil(de) }
  const save = async () => {
    if (invalida) return setError('Cada meta é um número entre 0 e 100.')
    try { await api.repo.saveMetasClasse(metas); await reload(); change(null) } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }

  return (
    <div className="flex flex-col gap-4.5 md:gap-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ToggleGroup type="single" variant="outline" aria-label="Metas prontas" value={edited === null ? 'minhas' : perfil} className="max-w-full overflow-x-auto"
          onValueChange={v => { if (v === 'minhas') return change(null); const p = PERFIS.find(x => x.id === v); if (p) change(toDraft(p.metas), p.id) }}>
          <ToggleGroupItem value="minhas" className="h-7.5">Minhas</ToggleGroupItem>
          {PERFIS.map(p => <ToggleGroupItem key={p.id} value={p.id} title={`${p.descricao} ${resumo(p.metas)}`} className="h-7.5">{p.nome}</ToggleGroupItem>)}
        </ToggleGroup>
        {perfil && <p className="text-xs text-muted-foreground">{PERFIS.find(p => p.id === perfil)?.descricao}</p>}
      </div>

      <Card className="gap-4">
        <h2 className="text-base font-semibold">Quanto você quer em cada classe</h2>
        {preenchidas.length > 0 && <StackedBar legend={false} segments={preenchidas.map(([k, v]) => ({ label: classTitle(k), value: v, color: classVar(k) }))} />}
        <div className="divide-y">
          {rows.map(k => (
            <div key={k} className="flex items-center gap-3.5 py-2.5">
              <span className="size-2.5 shrink-0 rounded-xs" style={{ background: classVar(k) }} aria-hidden />
              <Label htmlFor={`meta-${k}`} className="flex-1 font-normal">{classTitle(k)}</Label>
              <div className="relative">
                <Input id={`meta-${k}`} className="w-23 pr-8 text-right" inputMode="decimal" placeholder="0" value={draft[k] ?? ''} onChange={e => change({ ...draft, [k]: e.target.value })} />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>%</span>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          As metas somam <b className="text-foreground">{num(soma)}%</b>{avisoSoma && <span className="text-s-duvida">; o cálculo usa a proporção entre elas</span>}.
          {preenchidas.length > 0 && semMeta.length > 0 && <> Com posição e sem meta, não {semMeta.length === 1 ? 'recebe' : 'recebem'} aporte: {nomes(semMeta)}.</>}
        </p>
        {preenchidas.length > 0 && semPosicao.length > 0 && <p className="text-xs text-s-duvida">Com meta e sem ativo para receber o aporte: {nomes(semPosicao)}. Essa parte fica como não alocada.</p>}
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()}>Salvar metas</Button>
          {edited !== null && <Button variant="ghost" onClick={() => change(null)}>Voltar às minhas</Button>}
        </div>
      </Card>
    </div>
  )
}
