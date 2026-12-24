import type { ReactNode } from 'react'
import { classColor } from '../resumoInvestimentos/build'
import { ico } from '../../ui/palette'
import { formatCents } from '../../domain/money'
import { groupRf, type RfGroupItem } from './build'
import { pct, signedCents, tone } from './fmt'

/** Linha de posição igual para toda classe: avatar, nome + detalhe, valor de hoje, resultado e custo (com as ações embaixo). */
export function PosRow({ cls, avatar, name, detail, cols, value, valueSub, gain, gainSub, gainTone = '', cost, actions }: {
  cls: string; avatar: string; name: ReactNode; detail?: ReactNode; cols?: ReactNode /* colunas extras antes do valor (bolsa: segmento, DY, último provento) */; value: ReactNode; valueSub?: ReactNode
  gain: ReactNode; gainSub?: ReactNode; gainTone?: string; cost?: ReactNode; actions?: ReactNode
}) {
  const color = classColor(cls)
  return (
    <div className={cols ? 'pos-row pos-row-x' : 'pos-row'}>
      <span className="tk-av" style={ico(color)} aria-hidden>{avatar.slice(0, 4).toUpperCase()}</span>
      <span className="pos-n"><span className="pos-name">{name}</span>{detail && <span className="t2">{detail}</span>}</span>
      {cols}
      <span className="r">{value}{valueSub && <small className="t2">{valueSub}</small>}</span>
      <span className={`r ${gainTone}`}>{gain}{gainSub && <small>{gainSub}</small>}</span>
      <span className="r t2 pos-cost">{cost}{actions && <span className="pos-act">{actions}</span>}</span>
    </div>
  )
}

/** Linhas agrupadas (tipo, segmento), cada grupo com total e resultado; com um grupo só, as linhas sem cabeçalho. */
export function PosGroups({ items, rank, byValue }: { items: RfGroupItem<ReactNode>[]; rank?: (g: string) => number; byValue?: boolean }) {
  const groups = groupRf(items, rank, byValue)
  if (groups.length < 2) return <>{groups.flatMap(g => g.nodes)}</>
  return <>{groups.map(g => (
    <div key={g.label}>
      <div className="pos-group"><b>{g.label}</b><span className="muted">{g.nodes.length} {g.nodes.length === 1 ? 'item' : 'itens'}</span>
        <span className="r">{formatCents(g.valueCents)}{g.gainCents !== null && <small className={tone(g.gainCents)}>{signedCents(g.gainCents)}{g.gainPct !== null && ` · ${pct(g.gainPct)}`}</small>}</span></div>
      {g.nodes}
    </div>
  ))}</>
}
