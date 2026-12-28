// Allowlist fechada das funções que a Edge Function `data` roda. Sem npm: aqui: o cliente importa só o tipo (`typeof MODULES`).
// O refreshQuotes do yahoo precisa do fetch: vai pelo ops. Pluggy e Binance ficam nas Tasks 7 e 8.
import * as repo from '../db/repo.ts'
import * as gastosRepo from '../db/gastosRepo.ts'
import * as orcamentoRepo from '../db/orcamentoRepo.ts'
import * as rendaFixaRepo from '../db/rendaFixaRepo.ts'
import * as irRepo from '../db/irRepo.ts'
import * as bensRepo from '../db/bensRepo.ts'
import * as b3 from '../import/b3.ts'
import { importStatement } from '../import/extrato.ts'
import { importOrcamentoCsv } from '../import/orcamentoCsv.ts'
import { repairCryptoSymbols } from '../quotes/yahoo.ts'
import * as ops from './ops.ts'
import { exportAll } from './exportAll.ts'

export const MODULES = {
  repo, gastosRepo, orcamentoRepo, rendaFixaRepo, irRepo, bensRepo, b3, ops,
  exportData: { exportAll }, yahoo: { repairCryptoSymbols }, extrato: { importStatement }, orcamentoCsv: { importOrcamentoCsv },
}

const SYSTEM_FNS = new Set(['ops.refreshQuotes', 'repo.renormalizeBrokers', 'yahoo.repairCryptoSymbols', 'orcamentoRepo.createMonth', 'orcamentoRepo.saveLine'])
/**
 * Gravação automática, que sai sem "editado por". O `system` do corpo vem do navegador: só vale para a manutenção do app,
 * e no orçamento só para linha de origem automática (com sourceKey); o resto é edição de quem chamou.
 * shortcut: um gestor que forjar a chamada (sourceKey inventado ou createMonth) ainda grava qualquer linha do orçamento, ou um mês novo, sem o selo; upgrade: rodar o autoPlan no servidor.
 */
export const isSystemWrite = (fn: string, args: unknown[]): boolean =>
  SYSTEM_FNS.has(fn) && (fn !== 'orcamentoRepo.saveLine' || !!(args[0] as { sourceKey?: unknown } | null)?.sourceKey)
