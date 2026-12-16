import jsQR from 'jsqr'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ACTIVE_KEY, activeProfileId, markChosen, PICK_KEY } from '../profiles/active'
import { connect, forgetDevice, installTauri, OFFLINE, pairedDevice, parseInvite, phoneName } from './phone'

type Step = { kind: 'start'; error?: string } | { kind: 'scan' } | { kind: 'connecting' } | { kind: 'code'; code: string } | { kind: 'ready' } | { kind: 'lost' }

const box: React.CSSProperties = { maxWidth: 420, margin: '12vh auto 0', padding: 20, display: 'grid', gap: 12, textAlign: 'center' }

/** Celular: pareia (QR pela câmera, link colado ou o link do QR aberto direto) e só mostra o app depois do canal pronto. */
export function PhoneBoot({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<Step>({ kind: 'connecting' })
  const started = useRef(false)

  const start = async (device: string, secret: string | null, tries = 8): Promise<void> => {
    setStep({ kind: 'connecting' })
    try {
      const remote = await connect(device, secret ? { secret, name: phoneName() } : null, code => setStep({ kind: 'code', code }))
      // as stores leem as chaves do perfil na importação: se o computador está em outro perfil, recarrega uma vez já nele
      const profile = await remote.call('remote:profile') as string
      let pick = false
      try { pick = sessionStorage.getItem(PICK_KEY) === '1'; sessionStorage.removeItem(PICK_KEY) } catch { /* sem storage */ }
      if (!pick) markChosen(profile)
      if (profile !== activeProfileId()) {
        localStorage.setItem(ACTIVE_KEY, profile)
        return location.reload()
      }
      installTauri(remote)
      remote.onClose(() => setStep({ kind: 'lost' }))
      setStep({ kind: 'ready' })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      // o computador recarrega ao trocar de perfil e leva uns segundos para voltar ao relay
      if (message === OFFLINE && !secret && tries > 0) { await new Promise(r => setTimeout(r, 1500)); return start(device, secret, tries - 1) }
      if (/não está mais pareado|não é o que foi pareado/.test(message)) forgetDevice()
      setStep({ kind: 'start', error: message })
    }
  }

  const useInvite = (text: string) => {
    const inv = parseInvite(text)
    if (!inv) return setStep({ kind: 'start', error: 'Esse não é um QR de pareamento do Yield.' })
    // QR de outro relay: a página certa é a dele
    if (inv.url.origin !== location.origin) { location.href = inv.url.href; return }
    void start(inv.device, inv.secret)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    const inv = parseInvite(location.href)
    if (inv) { history.replaceState(null, '', location.pathname); void start(inv.device, inv.secret); return }
    const device = pairedDevice()
    if (device) void start(device, null); else setStep({ kind: 'start' })
  }, [])

  if (step.kind === 'ready') return <>{children}</>
  if (step.kind === 'lost') return <>{children}<Lost /></>
  return (
    <div style={box}>
      <h1 style={{ margin: 0 }}>Yield</h1>
      {step.kind === 'connecting' && <div className="muted">Conectando ao computador…</div>}
      {step.kind === 'code' && <>
        <div className="muted">Confirme no computador se o código é o mesmo:</div>
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: 6, color: 'var(--strong)' }}>{step.code}</div>
      </>}
      {step.kind === 'scan' && <Scanner onCode={useInvite} onCancel={() => setStep({ kind: 'start' })} />}
      {step.kind === 'start' && <Start error={step.error} retry={pairedDevice() ? () => void start(pairedDevice()!, null) : undefined}
        onScan={() => setStep({ kind: 'scan' })} onPaste={useInvite} />}
    </div>
  )
}

function Start({ error, retry, onScan, onPaste }: { error?: string; retry?: () => void; onScan(): void; onPaste(text: string): void }) {
  const [text, setText] = useState('')
  return <>
    {error && <div className="card" style={{ color: 'var(--neg)' }}>{error}</div>}
    {retry && <button className="b pri" onClick={retry}>Tentar de novo</button>}
    <div className="muted">No Yield do computador, abra Configurações → Acesso pelo celular → Parear um celular e escaneie o QR por aqui.</div>
    <button className={retry ? 'b' : 'b pri'} onClick={onScan}>Escanear QR</button>
    <form style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); onPaste(text) }}>
      <input className="in" style={{ flex: 1 }} placeholder="ou cole o link do QR" value={text} onChange={e => setText(e.target.value)} />
      <button className="b" disabled={!text.trim()}>Parear</button>
    </form>
    <div className="muted" style={{ fontSize: 12 }}>No iPhone, adicione esta página à Tela de Início antes de parear e pareie de dentro dela: o atalho não enxerga o pareamento feito no Safari.</div>
  </>
}

/** Câmera traseira + jsQR (o Safari do iPhone não tem BarcodeDetector). */
function Scanner({ onCode, onCancel }: { onCode(text: string): void; onCancel(): void }) {
  const video = useRef<HTMLVideoElement>(null)
  const found = useRef(onCode)
  found.current = onCode
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let stream: MediaStream | null = null, frame = 0, done = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const tick = () => {
      const v = video.current
      if (done || !v) return
      if (v.readyState >= v.HAVE_ENOUGH_DATA) {
        canvas.width = v.videoWidth; canvas.height = v.videoHeight
        ctx.drawImage(v, 0, 0)
        const qr = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })
        if (qr?.data) { done = true; return found.current(qr.data) }
      }
      frame = requestAnimationFrame(tick)
    }
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(s => {
        if (done) return s.getTracks().forEach(t => t.stop())
        stream = s
        const v = video.current!
        v.srcObject = s
        void v.play()
        frame = requestAnimationFrame(tick)
      })
      .catch(e => setError(`Sem acesso à câmera: ${e instanceof Error ? e.message : String(e)}`))
    if (!navigator.mediaDevices) setError('Este navegador não dá acesso à câmera (a página precisa estar em https).')
    return () => { done = true; cancelAnimationFrame(frame); stream?.getTracks().forEach(t => t.stop()) }
  }, [])
  return <>
    {error ? <div className="card" style={{ color: 'var(--neg)' }}>{error}</div>
      : <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000' }} />}
    <button className="b" onClick={onCancel}>Cancelar</button>
  </>
}

const Lost = () => (
  <div role="alertdialog" aria-label="Conexão perdida" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'grid', placeItems: 'center', zIndex: 1000 }}>
    <div className="card" style={{ display: 'grid', gap: 10, textAlign: 'center', maxWidth: 320 }}>
      <b style={{ color: 'var(--strong)' }}>Conexão com o computador perdida</b>
      <button className="b pri" onClick={() => location.reload()}>Reconectar</button>
    </div>
  </div>
)
