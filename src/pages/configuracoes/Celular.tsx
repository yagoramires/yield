import { useEffect, useState, useSyncExternalStore } from 'react'
import { renderSVG } from 'uqr'
import { configure, confirm, forget, pair, phoneState, subscribe, validRelay, type Status } from '../../phone/desktop'
import { errText } from '../../domain/text'

const STATUS: Record<Status, [string, string]> = {
  off: ['desligado', ''], connecting: ['conectando…', ''], online: ['no ar', 'ok'], offline: ['sem relay', 'bad'], error: ['erro', 'bad'],
}
const day = (ms: number) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Acesso pelo celular: liga a conexão com o relay, mostra o QR de pareamento e a lista de celulares pareados. */
export function Celular() {
  const s = useSyncExternalStore(subscribe, phoneState)
  const [relay, setRelay] = useState(s.relay)
  const [msg, setMsg] = useState<string | null>(null)
  const [, tick] = useState(0)
  useEffect(() => { if (!s.link) return; const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [s.link])
  const [label, tone] = STATUS[s.status]
  const left = s.link ? Math.max(0, Math.round((s.link.until - Date.now()) / 1000)) : 0
  const dirty = relay.trim() !== s.relay

  return (
    <div className="card">
      <div className="row">
        <b style={{ color: 'var(--strong)' }}>Acesso pelo celular</b>
        <span className={`pill ${tone}`}>{label}</span>
      </div>
      <div className="muted" style={{ margin: '4px 0 10px' }}>
        Abre o Yield no celular falando com este computador por um relay, com tudo criptografado de ponta a ponta: o relay só repassa o que não consegue ler.
        O Yield precisa estar aberto aqui.
      </div>
      <label className="toggle-row">
        <span>Ligado</span>
        <input type="checkbox" className="switch" role="switch" checked={s.on} disabled={!validRelay(relay.trim())}
          onChange={() => configure({ on: !s.on, relay: relay.trim() })} />
      </label>
      <form style={{ display: 'flex', gap: 8, marginTop: 10 }} onSubmit={e => { e.preventDefault(); configure({ on: s.on, relay }) }}>
        <input className="in" style={{ flex: 1 }} placeholder="Endereço do relay (https://…)" aria-label="Endereço do relay" value={relay} onChange={e => setRelay(e.target.value)} />
        {dirty && <button className="b" disabled={!validRelay(relay.trim())}>Salvar</button>}
      </form>
      {s.error && <div style={{ color: 'var(--neg)', marginTop: 8 }}>{s.error}</div>}

      {s.pending ? (
        <div className="card" style={{ marginTop: 12 }}>
          <b style={{ color: 'var(--strong)' }}>{s.pending.name} quer parear</b>
          <div className="muted" style={{ margin: '4px 0' }}>Confira se o celular mostra o mesmo código:</div>
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: 5, color: 'var(--strong)' }}>{s.pending.code}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="b pri" onClick={() => confirm(true)}>Confirmar</button>
            <button className="b ghost" onClick={() => confirm(false)}>Recusar</button>
          </div>
        </div>
      ) : s.link && left > 0 ? (
        <div style={{ marginTop: 12, display: 'grid', justifyItems: 'center', gap: 6 }}>
          <div style={{ width: 220, background: '#fff', padding: 8, borderRadius: 8 }} aria-label="QR de pareamento"
            dangerouslySetInnerHTML={{ __html: renderSVG(s.link.url, { border: 1 }) }} />
          <div className="muted">Escaneie pela tela do Yield no celular. Vale uma vez, por mais {left}s.</div>
          <button className="b ghost" onClick={() => void navigator.clipboard.writeText(s.link!.url)}>Copiar link</button>
        </div>
      ) : (
        <button className="b pri" style={{ marginTop: 12 }} disabled={s.status !== 'online'}
          onClick={() => { try { pair(); setMsg(null) } catch (e) { setMsg(errText(e)) } }}>Parear um celular</button>
      )}
      {msg && <div style={{ color: 'var(--neg)', marginTop: 8 }}>{msg}</div>}

      {s.devices.length > 0 && <div style={{ marginTop: 14, display: 'grid', gap: 8 }}>
        {s.devices.map(d => (
          <div key={d.id} className="row">
            <span>{d.name} {d.live && <span className="pill ok">conectado</span>}
              <small className="muted" style={{ display: 'block' }}>pareado em {day(d.added)}{d.seen ? ` · visto em ${day(d.seen)}` : ''}</small></span>
            <button className="b ghost" onClick={() => void forget(d.id)}>Esquecer</button>
          </div>
        ))}
      </div>}
      <div className="muted" style={{ marginTop: 12, fontSize: 12 }}>
        Um celular pareado vê e altera os dados do perfil aberto aqui (o PIN continua valendo). Esqueça um celular perdido.
        Quem roda o relay entrega a página do celular: se não confia em quem roda, rode o seu (pasta relay/ do projeto).
      </div>
    </div>
  )
}
