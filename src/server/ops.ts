import type { Db } from '../db/db.ts'
import { refreshQuotes as refresh } from '../quotes/yahoo.ts'

// Funções que no servidor recebem uma dependência que o cliente não manda (o fetch não passa pelo JSON).
export const refreshQuotes = (db: Db, symbols: string[]) => refresh(db, symbols, fetch)
