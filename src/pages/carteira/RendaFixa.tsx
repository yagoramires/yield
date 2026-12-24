import { ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { formatCents } from '../../domain/money'
import type { RfHolding } from '../../domain/rendaFixa'
import { pct, signedCents, tone } from './fmt'
import { PosGroups, PosRow } from './PosRow'
import { rfGroup, type RfGroupItem } from './build'
import type { SectionId } from '../configuracoes/secoes'
import { brDate } from '../../domain/text'

/** Renda fixa por tipo (ETF, Tesouro, CDB…), cada grupo com total e resultado. Títulos da B3: aplicado, valor de hoje e rendimento; os encerrados ficam recolhidos.
 * `extra`: as linhas que não são títulos da B3 (ETF de renda fixa, banco, à mão), já montadas. */
export function RendaFixa({ list, extra, onOpenSettings }: { list: RfHolding[]; extra: RfGroupItem<ReactNode>[]; onOpenSettings(at?: SectionId): void }) {
  const [showClosed, setShowClosed] = useState(false)
  const open = list.filter(h => !h.closed)
  const closed = list.filter(h => h.closed)
  const row = (h: RfHolding) => (
    <PosRow key={h.key} cls="renda_fixa" avatar={/^tesouro/i.test(h.name) ? 'TD' : h.name.split(' ')[0]} name={h.name}
      detail={[h.issuer ?? (/^tesouro/i.test(h.name) ? 'Tesouro Nacional' : null), h.indexer, h.maturity && `vence ${brDate(h.maturity)}`].filter(Boolean).join(' · ')}
      value={h.closed ? (h.gainCents === null ? '—' : `recebido ${formatCents(h.receivedCents)}`) : h.valueCents === null ? '—' : formatCents(h.valueCents)}
      valueSub={h.needsNewerPosicao ? <span className="tag">importe uma Posição mais recente</span> : h.asOf && `valor de ${brDate(h.asOf).slice(0, 5)}`}
      gain={h.gainCents === null ? <span className="t2">{h.closed ? 'sem valor de resgate na B3' : '—'}</span> : signedCents(h.gainCents)}
      gainSub={h.gainPct !== null && pct(h.gainPct)} gainTone={tone(h.gainCents)}
      cost={h.closed ? 'encerrado' : h.appliedCents === null ? 'aplicado desconhecido' : `aplicado ${formatCents(h.appliedCents)}`} />
  )
  const body = <PosGroups items={[...extra, ...open.map(h => ({ group: rfGroup(h.name), valueCents: h.valueCents, gainCents: h.gainCents, node: row(h) }))]} />
  if (!list.length) return <>{body}<div className="muted pos-empty">Nenhum título da B3 ainda. Importe a <b>Posição</b> e a <b>Movimentação</b> da Área do Investidor em <button className="link" onClick={() => onOpenSettings('importar')}>Configurações › Importar arquivos</button>.</div></>
  return (
    <>
      {body}
      {closed.length > 0 && <button className="link pos-more" aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)}><ChevronRight size={13} className="chev" aria-hidden />{showClosed ? 'Esconder encerrados' : `Ver encerrados (${closed.length})`}</button>}
      {showClosed && closed.map(row)}
    </>
  )
}
