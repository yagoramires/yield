import type { Db } from './db.ts'
import { formatCnpj } from '../domain/declaracao.ts'
import type { Broker, Issuer } from '../domain/records.ts'


export async function loadCadastro(db: Db): Promise<{ issuers: Issuer[]; brokers: Broker[] }> {
  const [issuers, brokers] = await Promise.all([
    db.select<Issuer>('SELECT ticker, name, cnpj FROM issuers ORDER BY ticker'),
    db.select<Broker>('SELECT code, name, cnpj FROM brokers ORDER BY code'),
  ])
  return { issuers, brokers }
}

const clean = (name: string) => {
  const n = name.trim()
  if (!n) throw new Error('Razão social: preencha o nome')
  return n
}

export async function saveIssuer(db: Db, i: Issuer): Promise<void> {
  await db.execute('INSERT INTO issuers (ticker, name, cnpj) VALUES (?, ?, ?) ON CONFLICT (owner_id, ticker) DO UPDATE SET name = excluded.name, cnpj = excluded.cnpj', [i.ticker.trim().toUpperCase(), clean(i.name), formatCnpj(i.cnpj)])
}

export async function saveBroker(db: Db, b: Broker): Promise<void> {
  await db.execute('INSERT INTO brokers (code, name, cnpj) VALUES (?, ?, ?) ON CONFLICT (owner_id, code) DO UPDATE SET name = excluded.name, cnpj = excluded.cnpj', [b.code, clean(b.name), formatCnpj(b.cnpj)])
}

/** Só acrescenta: quem já está cadastrado (inclusive editado à mão) fica como está. Devolve quantos entraram. */
export async function addIssuers(db: Db, issuers: Issuer[]): Promise<number> {
  let n = 0
  for (const i of issuers) n += (await db.execute('INSERT INTO issuers (ticker, name, cnpj) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [i.ticker, i.name, i.cnpj])).rowsAffected
  return n
}
