import { useEffect, useState, useSyncExternalStore } from 'react'
import { renderSVG } from 'uqr'
import { configure, confirm, forget, pair, phoneState, subscribe, validRelay, type Status } from '../../phone/desktop'
import { errText } from '../../domain/text'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

const STATUS: Record<Status, [string, string]> = {
  off: ['desligado', ''], connecting: ['conectando…', ''], online: ['no ar', 'ok'], offline: ['sem relay', 'bad'], error: ['erro', 'bad'],
}
const TONE: Record<string, string> = { ok: 'border-primary/40 text-primary', bad: 'border-destructive/40 text-destructive', '': 'text-muted-foreground' }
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
    <Card className="gap-3 p-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">Acesso pelo celular</h2>
          <Badge variant="outline" className={TONE[tone]}>{label}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Abre o Yield no celular falando com este computador por um relay, com tudo criptografado de ponta a ponta: o relay só repassa o que não consegue ler.
          O Yield precisa estar aberto aqui.
        </p>
      </div>
      <Label className="flex items-center justify-between gap-3 text-sm font-normal text-foreground">
        <span>Ligado</span>
        <Switch checked={s.on} disabled={!validRelay(relay.trim())}
          onCheckedChange={() => configure({ on: !s.on, relay: relay.trim() })} />
      </Label>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); configure({ on: s.on, relay }) }}>
        <Input className="h-8 flex-1" placeholder="Endereço do relay (https://…)" aria-label="Endereço do relay" value={relay} onChange={e => setRelay(e.target.value)} />
        {dirty && <Button size="sm" variant="outline" disabled={!validRelay(relay.trim())}>Salvar</Button>}
      </form>
      {s.error && <div className="text-sm text-destructive">{s.error}</div>}

      {s.pending ? (
        <div className="rounded-md border p-3.5">
          <b className="text-sm text-foreground">{s.pending.name} quer parear</b>
          <p className="my-1 text-xs text-muted-foreground">Confira se o celular mostra o mesmo código:</p>
          <div className="font-mono text-3xl font-bold tracking-[5px] text-foreground">{s.pending.code}</div>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => confirm(true)}>Confirmar</Button>
            <Button size="sm" variant="ghost" onClick={() => confirm(false)}>Recusar</Button>
          </div>
        </div>
      ) : s.link && left > 0 ? (
        <div className="grid justify-items-center gap-1.5">
          <div className="w-[220px] rounded-lg bg-white p-2" aria-label="QR de pareamento"
            dangerouslySetInnerHTML={{ __html: renderSVG(s.link.url, { border: 1 }) }} />
          <p className="text-xs text-muted-foreground">Escaneie pela tela do Yield no celular. Vale uma vez, por mais {left}s.</p>
          <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(s.link!.url)}>Copiar link</Button>
        </div>
      ) : (
        <Button size="sm" className="self-start" disabled={s.status !== 'online'}
          onClick={() => { try { pair(); setMsg(null) } catch (e) { setMsg(errText(e)) } }}>Parear um celular</Button>
      )}
      {msg && <div className="text-sm text-destructive">{msg}</div>}

      {s.devices.length > 0 && <div className="grid gap-2">
        {s.devices.map(d => (
          <div key={d.id} className="flex items-center justify-between gap-3">
            <span className="text-sm text-foreground">{d.name} {d.live && <Badge variant="outline" className={cn('ml-1', TONE.ok)}>conectado</Badge>}
              <small className="block text-xs text-muted-foreground">pareado em {day(d.added)}{d.seen ? ` · visto em ${day(d.seen)}` : ''}</small></span>
            <Button size="sm" variant="ghost" onClick={() => void forget(d.id)}>Esquecer</Button>
          </div>
        ))}
      </div>}
      <p className="text-xs text-muted-foreground">
        Um celular pareado vê e altera os dados do perfil aberto aqui (o PIN continua valendo). Esqueça um celular perdido.
        Quem roda o relay entrega a página do celular: se não confia em quem roda, rode o seu (pasta relay/ do projeto).
      </p>
    </Card>
  )
}
