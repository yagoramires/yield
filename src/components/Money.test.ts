import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Money } from './Money'
import { setMasked } from '@/domain/money'

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ')

test('Money: centavos em BRL, sinal explícito usa o módulo e a cor vem do tom', () => {
  expect(text(renderToStaticMarkup(createElement(Money, { cents: 123456 })))).toBe('R$ 1.234,56')
  const out = renderToStaticMarkup(createElement(Money, { cents: -5000, sign: '−', tone: 'destructive' }))
  expect(text(out)).toBe('−R$ 50,00')
  expect(out).toContain('text-destructive')
  expect(text(renderToStaticMarkup(createElement(Money, { cents: 5000, sign: '+', tone: 'pos' })))).toBe('+R$ 50,00')
})

test('Money: modo olhinho esconde o valor', () => {
  setMasked(true)
  try { expect(text(renderToStaticMarkup(createElement(Money, { cents: 100, sign: '+' })))).toBe('+R$ •••••') } finally { setMasked(false) }
})
