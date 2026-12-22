import type { Account } from './records.ts'
import type { Month } from './types.ts'

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const monthName = (m: Month) => MONTHS[Number(m.slice(5, 7)) - 1]
export const accountLabel = (a: Account | undefined) => (a ? `${a.name}${a.number ? ` ···${a.number.replace(/\D/g, '').slice(-4)}` : ''}` : '—')
export const brDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
export const brDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
