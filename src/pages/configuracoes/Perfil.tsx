import { setOnboarding } from '../../onboarding/state'

/** Atalhos para refazer o setup inicial e rever o tour. */
export function Perfil() {
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <b style={{ color: 'var(--strong)' }}>Primeiros passos</b>
      <div className="muted" style={{ margin: '4px 0 12px' }}>Refaça o setup inicial ou reveja o tour do app</div>
      <div className="btns">
        <button className="b" onClick={() => setOnboarding({ setup: 0 })}>Refazer setup inicial</button>
        <button className="b" onClick={() => setOnboarding({ tour: true })}>Rever tour</button>
      </div>
    </div>
  )
}
