import { useState } from 'react'
import { StackedBar } from '@/components/StackedBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PERFIS } from '../../domain/perfis'
import { errText } from '../../domain/text'
import { useData } from '../../state/DataProvider'
import { carteiraClasses, classTitle, classVar, type ClassKey } from '../carteira/build'
import { avisosPerfil } from './build'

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
  const [error, setError] = useState<string | null>(null)

  const draft = edited ?? toDraft(data.metasClasse)
  const classes = carteiraClasses(derived.portfolio).map(c => c.key)
  const rows = [...new Set([...classes, ...Object.keys(data.metasClasse), ...Object.keys(draft)])] as ClassKey[]
  // campo vazio é classe sem meta
  const filled = rows.filter(k => draft[k]?.trim()).map(k => [k, Number(draft[k]!.trim().replace(',', '.'))] as const)
  const valid = filled.filter(([, v]) => v > 0 && v <= 100)
  const metas: Metas = Object.fromEntries(valid)
  const sum = valid.reduce((s, [, v]) => s + v, 0)
  const { semPosicao, semMeta } = avisosPerfil(metas, classes)

  const change = (next: Draft) => { setError(null); setEdited(next) }
  const save = async () => {
    if (filled.some(([, v]) => !(v >= 0 && v <= 100))) return setError('Cada meta é um número entre 0 e 100.')
    try { await api.repo.saveMetasClasse(metas); await reload(); setEdited(null) } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PERFIS.map(p => (
          <Button key={p.id} type="button" variant="outline" className="h-auto flex-col items-start justify-start gap-1 p-4 text-left whitespace-normal" onClick={() => change(toDraft(p.metas))}>
            <b className="text-foreground">{p.nome}</b>
            <span className="text-sm font-normal text-muted-foreground">{p.descricao}</span>
            <span className="text-xs font-normal">{resumo(p.metas)}</span>
          </Button>
        ))}
      </div>

      <Card className="gap-3 p-5">
        {rows.map(k => (
          <div key={k} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: classVar(k) }} aria-hidden />
            <Label htmlFor={`meta-${k}`} className="flex-1">{classTitle(k)}</Label>
            <Input id={`meta-${k}`} className="w-20 text-right" inputMode="decimal" placeholder="—" value={draft[k] ?? ''} onChange={e => change({ ...draft, [k]: e.target.value })} />
            <span className="text-sm text-muted-foreground">%</span>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">Soma das metas: <b>{num(sum)}%</b></p>
        <StackedBar segments={valid.map(([k, v]) => ({ label: classTitle(k), value: v, color: classVar(k) }))} />
        {/* diferença em centésimos, para o erro de ponto flutuante não disparar o aviso em 99,99 */}
        {Math.round(Math.abs(sum - 100) * 100) > 1 && <p className="text-sm text-s-duvida">as metas somam {num(sum)}%; o cálculo usa a proporção entre elas</p>}
        {valid.length > 0 && semPosicao.length > 0 && <p className="text-sm text-s-duvida">Com meta e sem ativo para receber o aporte: {nomes(semPosicao)}. Essa parte fica como não alocada.</p>}
        {valid.length > 0 && semMeta.length > 0 && <p className="text-sm text-s-duvida">Com posição e sem meta, não vão receber aporte: {nomes(semMeta)}.</p>}
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <div><Button size="sm" onClick={() => void save()}>Salvar metas</Button></div>
      </Card>
    </div>
  )
}
