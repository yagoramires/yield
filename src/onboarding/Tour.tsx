import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

/** Paradas do tour: o que existe na tela agora (seletores que não acham nada, ou acham algo escondido, saem). */
export const STOPS = [
  { sel: '[data-tour="Início"]', title: 'Início: o seu mês', text: 'Quanto entrou, quanto já foi de cada categoria e quanto vai sobrar. Vermelho é quando passou do plano.' },
  { sel: '[data-tour="Gastos"]', title: 'Gastos: para onde foi o dinheiro', text: 'O resumo do mês e, nas abas do alto, os lançamentos, as assinaturas e as categorias. O que o yield não soube classificar pede você.' },
  { sel: '[data-tour="Investir"]', title: 'Investir: a sua carteira', text: 'Ações, FIIs, renda fixa e cripto pelo preço de hoje. Nas abas do alto ficam o aporte, as notas e os proventos.' },
  { sel: '[data-tour="Mais"]', title: 'Mais: imposto, bens e ajustes', text: 'Imposto de Renda, imóveis e veículos, e as Configurações, onde dá para trocar o tema e as contas conectadas.' },
]

type Box = { left: number; top: number; right: number; bottom: number }

/** Retângulo que cobre todos os elementos visíveis; null se nenhum aparece (módulo desligado, ou o menu do outro tamanho de tela). */
export function union(rects: Box[]): Box | null {
  const vis = rects.filter(r => r.right > r.left && r.bottom > r.top)
  if (!vis.length) return null
  return { left: Math.min(...vis.map(r => r.left)), top: Math.min(...vis.map(r => r.top)), right: Math.max(...vis.map(r => r.right)), bottom: Math.max(...vis.map(r => r.bottom)) }
}

/** Balão ao lado do destaque; sem espaço à direita, vai para baixo ou, se também não couber (barra do celular), para cima. Sempre dentro da janela. */
export function tipPosition(r: Box, tip: { w: number; h: number }, win: { w: number; h: number }, gap = 14, margin = 12): { left: number; top: number } {
  const clamp = (v: number, max: number) => Math.max(margin, Math.min(v, max - margin))
  if (r.right + gap + tip.w <= win.w - margin) return { left: r.right + gap, top: clamp(r.top, win.h - tip.h) }
  const below = r.bottom + gap
  return { left: clamp(r.left, win.w - tip.w), top: clamp(below + tip.h <= win.h - margin ? below : r.top - gap - tip.h, win.h - tip.h) }
}

const measure = (): (Box | null)[] => STOPS.map(s => union([...document.querySelectorAll(s.sel)].map(e => e.getBoundingClientRect())))

export function Tour({ onDone }: { onDone(): void }) {
  const [boxes, setBoxes] = useState<(Box | null)[] | null>(null)
  const [i, setI] = useState(0)
  const tip = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const m = () => setBoxes(measure())
    m()
    window.addEventListener('resize', m)
    return () => window.removeEventListener('resize', m)
  }, [])

  const stops = (boxes ?? []).flatMap((b, k) => (b ? [{ ...STOPS[k], box: b }] : []))
  const stop = stops[Math.min(i, stops.length - 1)]

  useEffect(() => { if (boxes && !stops.length) onDone() }, [boxes, stops.length, onDone])
  useLayoutEffect(() => {
    if (!stop || !tip.current) return
    setPos(tipPosition(stop.box, { w: tip.current.offsetWidth, h: tip.current.offsetHeight }, { w: window.innerWidth, h: window.innerHeight }))
    tip.current.querySelector<HTMLElement>('[data-tour-next]')?.focus()
  }, [stop?.title, boxes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onDone() } }
    document.addEventListener('keydown', esc, true)
    return () => document.removeEventListener('keydown', esc, true)
  }, [onDone])

  if (!stop) return null
  const last = i >= stops.length - 1
  const pad = 4
  return (
    <div className="fixed inset-0 z-60" aria-live="polite">
      <div className="pointer-events-none fixed rounded-lg shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] outline-2 outline-primary transition-all duration-200 motion-reduce:transition-none" style={{ left: stop.box.left - pad, top: stop.box.top - pad, width: stop.box.right - stop.box.left + pad * 2, height: stop.box.bottom - stop.box.top + pad * 2 }} />
      <div ref={tip} className="fixed w-67.5 rounded-lg border border-primary/40 bg-popover px-3.5 py-3 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="tour-t" style={pos ?? { visibility: 'hidden' }}>
        <div className="text-xs text-muted-foreground">{i + 1} de {stops.length}</div>
        <b id="tour-t" className="text-sm font-semibold text-foreground">{stop.title}</b>
        <p className="mt-1.5 mb-2.5 text-xs leading-snug text-muted-foreground">{stop.text}</p>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={onDone}>Pular tour</Button>
          <span className="flex-1" />
          {i > 0 && <Button variant="outline" size="sm" onClick={() => setI(i - 1)}>Voltar</Button>}
          <Button size="sm" data-tour-next onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'Concluir' : 'Próximo'}</Button>
        </div>
      </div>
    </div>
  )
}
