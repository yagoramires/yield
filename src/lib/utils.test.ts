import { expect, it } from 'vitest'
import { cn } from './utils'

it('tamanho de fonte próprio não é confundido com cor', () => {
  expect(cn('text-2xs', 'text-muted-foreground')).toBe('text-2xs text-muted-foreground')
  expect(cn('text-kpi text-foreground')).toBe('text-kpi text-foreground')
  expect(cn('text-sm', 'text-2xs')).toBe('text-2xs')
})
