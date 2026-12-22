import { useActingOwner } from '../cloud/actingOwner'

export function editedByLabel(updatedBy: string | null, owner: string, names: Map<string, string>): string | null {
  if (!updatedBy || updatedBy === owner) return null
  return `editado por ${names.get(updatedBy) ?? 'gestor'}`
}

export function EditedBy({ updatedBy }: { updatedBy?: string | null }) {
  const { owner, names } = useActingOwner()
  const label = editedByLabel(updatedBy ?? null, owner, names)
  return label ? <span className="muted">· {label}</span> : null
}
