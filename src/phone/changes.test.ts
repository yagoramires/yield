import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRemoteChange, remoteChanged, setBroadcast, wrote } from './changes'

afterEach(() => vi.useRealTimers())

describe('aviso de mudança entre aparelhos', () => {
  it('agrupa uma rajada de gravações num recarregamento só', () => {
    vi.useFakeTimers()
    const reload = vi.fn()
    const off = onRemoteChange(reload)
    for (let i = 0; i < 50; i++) remoteChanged()
    vi.advanceTimersByTime(299)
    expect(reload).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(reload).toHaveBeenCalledTimes(1)
    off()
    remoteChanged(); vi.advanceTimersByTime(300)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('gravar só avisa os celulares onde o computador registrou o aviso', () => {
    expect(() => wrote()).not.toThrow() // celular: nada registrado
    const push = vi.fn()
    setBroadcast(push)
    wrote()
    expect(push).toHaveBeenCalledTimes(1)
  })
})
