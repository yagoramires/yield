import { describe, expect, it } from 'vitest'
import { categoryLook, ICON_CHOICES } from './CategoryIcon'
import { TINT } from './palette'

describe('categoryLook', () => {
  it('padrão do id, escolha salva por cima, desconhecido vira etiqueta e null é sem categoria', () => {
    expect(categoryLook({ id: 'mercado', icon: null, color: null })).toMatchObject({ icon: 'shopping-cart', color: TINT.verde })
    expect(categoryLook({ id: 'mercado', icon: 'store', color: TINT.coral })).toMatchObject({ icon: 'store', color: TINT.coral })
    expect(categoryLook({ id: 'x', icon: 'nao-existe', color: null })).toMatchObject({ icon: 'tag', color: TINT.cinza })
    expect(categoryLook(null)).toMatchObject({ icon: 'circle-help', color: '#fbc959' })
  })
  it('cor salva da paleta antiga aparece com a equivalente da nova; cor fora das duas fica como está', () => {
    expect(categoryLook({ id: 'mercado', icon: null, color: '#FF7A8A' }).color).toBe(TINT.coral)
    expect(categoryLook({ id: 'mercado', icon: null, color: '#123456' }).color).toBe('#123456')
  })
  it('para desenhar, a padrão sem escolha usa a cor própria do tema; a escolhida vale como foi salva', () => {
    expect(categoryLook({ id: 'moradia', icon: null, color: null }).tone).toBe(`var(--cat-moradia, var(--tom-areia, ${TINT.areia}))`)
    expect(categoryLook({ id: 'moradia', icon: null, color: TINT.areia }).tone).toBe(`var(--tom-areia, ${TINT.areia})`)
    expect(categoryLook({ id: 'minha', icon: null, color: null }).tone).toBe(`var(--tom-cinza, ${TINT.cinza})`)
  })
  it('as escolhas da tela incluem os ícones padrão e as 9 cores da paleta', () => {
    expect(ICON_CHOICES).toEqual(expect.arrayContaining(['shopping-cart', 'utensils', 'tag', 'paw-print']))
    expect(new Set(ICON_CHOICES).size).toBe(ICON_CHOICES.length)
    expect(new Set(Object.values(TINT)).size).toBe(9)
  })
})
