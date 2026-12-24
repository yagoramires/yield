import { useActingOwner } from '../cloud/actingOwner'

export function editedByLabel(updatedBy: string | null, owner: string, names: Map<string, string>): string | null {
  if (!updatedBy || updatedBy === owner) return null
  return `editado por ${names.get(updatedBy) ?? 'gestor'}`
}

// `info` (mesmo vazio): linha de baixo do Orçamento, que só aparece se houver texto ou selo; sem ele, um trecho solto ("· selo") para a linha de Lançamentos
export function EditedBy({ updatedBy, info }: { updatedBy?: string | null; info?: string }) {
  const { owner, names } = useActingOwner()
  const label = editedByLabel(updatedBy ?? null, owner, names)
  if (info === undefined) return label ? <span className="text-xs text-muted-foreground">· {label}</span> : null
  const text = [info, label].filter(Boolean).join(' · ')
  return text ? <div className="truncate text-xs text-muted-foreground">{text}</div> : null
}
