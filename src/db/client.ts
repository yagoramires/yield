// Só o tipo: o `Db` existe só no servidor (Edge Function `data`); o app chama os repos pelo `api`.
export type { Db } from './db'
