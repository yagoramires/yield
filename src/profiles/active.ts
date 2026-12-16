import { invoke } from '@tauri-apps/api/core'
import { LEGACY_ID, SCOPED_KEYS, SETUP_KEY, newProfile, randomId, scopedKey, type Profile, type ProfilesFile } from './profiles'
import { errText } from '../domain/text'
import { channelClosed, IS_PHONE } from '../phone/phone'

// Perfil ativo mora no localStorage; trocar de perfil recarrega a janela, então as stores já leem as chaves certas na importação.
export const ACTIVE_KEY = 'yield.perfilAtivo'
// sessionStorage: o perfil já escolhido nesta abertura do app (some ao fechar).
const CHOSEN_KEY = 'yield.perfilEscolhido'

export function activeProfileId(): string {
  try { return localStorage.getItem(ACTIVE_KEY) || LEGACY_ID } catch { return LEGACY_ID }
}

export const scoped = (key: string): string => scopedKey(key, activeProfileId())

export function chosenThisSession(): string | null {
  try { return sessionStorage.getItem(CHOSEN_KEY) } catch { return null }
}

export function markChosen(id: string): void {
  try { sessionStorage.setItem(CHOSEN_KEY, id) } catch { /* sem storage: pergunta de novo no próximo reload */ }
}

// A IA e o banco do perfil anterior não podem seguir abertos com a janela nova: o servidor de IA enxerga dados dele e o pool SQL fica preso no processo.
async function releasePrevious(): Promise<void> {
  await invoke('ai_stop').catch(() => {})
  await invoke('profile_lock').catch(() => {})
}

export async function switchTo(id: string): Promise<void> {
  if (IS_PHONE) {
    // quem troca é o computador; o celular recarrega quando ele cair para reabrir no perfil novo
    await invoke('remote:switch', { id })
    try { localStorage.setItem(ACTIVE_KEY, id) } catch { /* sem storage: abre no perfil do computador */ }
    await Promise.race([channelClosed, new Promise(r => setTimeout(r, 5000))])
    return location.reload()
  }
  try { localStorage.setItem(ACTIVE_KEY, id) } catch { /* sem storage: o reload volta ao perfil anterior */ }
  markChosen(id)
  await releasePrevious()
  location.reload()
}

/** Grava o perfil novo (com `save`, que pode recusar e o erro sobe ao formulário) e já entra nele. */
export async function createAndSwitch(profiles: Profile[], input: { name: string; color: string; avatar: string | null }, save: (next: ProfilesFile) => Promise<void>): Promise<void> {
  const p = newProfile(input, new Date().toISOString(), randomId)
  await save({ version: 1, profiles: [...profiles, p] })
  try { localStorage.setItem(scopedKey(SETUP_KEY, p.id), '0') } catch { /* sem storage: o perfil abre sem o setup */ }
  await switchTo(p.id)
}

export interface RestoreNewSteps {
  save(f: ProfilesFile): Promise<void>
  activate(p: Profile): Promise<void>
  swap(): Promise<unknown>
  discard(): Promise<void>
}

/** Perfil novo com os dados de um backup já aberto (`stageBackup`): lista, ativa e troca o banco, nessa ordem. Qualquer falha descarta o restore.db. */
export async function createFromBackup(profiles: Profile[], input: { name: string; color: string; avatar: string | null }, s: RestoreNewSteps, now: string, randomId: () => string): Promise<{ profile: Profile | null; error: string | null }> {
  const p = newProfile(input, now, randomId)
  try { await s.save({ version: 1, profiles: [...profiles, p] }) } catch (e) {
    await s.discard().catch(() => {})
    return { profile: null, error: `Não foi possível criar o perfil: ${errText(e)}` }
  }
  try {
    await s.activate(p)
    await s.swap()
  } catch (e) {
    await s.discard().catch(() => {})
    return { profile: p, error: `O perfil foi criado, mas o backup não entrou: ${errText(e)}` }
  }
  return { profile: p, error: null }
}

/** No celular, pede o seletor de perfis na próxima abertura (senão ele abre direto no perfil do computador). */
export const PICK_KEY = 'yield.celular.escolher'

export function lockToPicker(nextActiveId?: string): void {
  if (IS_PHONE) { try { sessionStorage.setItem(PICK_KEY, '1') } catch { /* sem storage: abre no perfil do computador */ } }
  if (nextActiveId) { try { localStorage.setItem(ACTIVE_KEY, nextActiveId) } catch { /* sem storage: segue o perfil anterior */ } }
  try { sessionStorage.removeItem(CHOSEN_KEY) } catch { /* sem storage: nada a apagar */ }
  void releasePrevious().finally(() => location.reload())
}

export function clearScoped(id: string): void {
  for (const k of SCOPED_KEYS) { try { localStorage.removeItem(scopedKey(k, id)) } catch { /* sem storage: nada a limpar */ } }
}

export interface DeleteSteps {
  save(f: ProfilesFile): Promise<void>
  close(): Promise<void>
  activate(p: Profile): Promise<void>
  /** null: tudo apagado; texto: os arquivos foram, mas o item do cofre ficou. Lança se os arquivos ficaram. */
  removeFiles(p: Profile): Promise<string | null>
  folder(): Promise<string>
}

/** null: apagado. `listed`: o perfil ainda está na lista (dá para cancelar); senão só resta seguir para o próximo. */
export type DeleteFailure = { listed: boolean; message: string } | null

/** Apaga o perfil ativo; o próximo da lista vira o ativo. A lista vai primeiro: se algo falhar depois, nenhum outro perfil se perde. */
export async function deleteActive(profiles: Profile[], target: Profile, s: DeleteSteps): Promise<DeleteFailure> {
  const rest = profiles.filter(p => p.id !== target.id)
  if (rest.length === 0) return { listed: true, message: 'Pelo menos um perfil fica.' }
  try { await s.save({ version: 1, profiles: rest }) } catch (e) { return { listed: true, message: `Não foi possível apagar o perfil: ${errText(e)}` } }
  let vaultError: string | null
  try {
    await s.close()
    await s.activate(rest[0]) // o Rust recusa apagar o perfil ativo
    vaultError = await s.removeFiles(target)
  } catch (e) {
    clearScoped(target.id)
    const dir = await s.folder().catch(() => 'de dados do Yield')
    return { listed: false, message: `O perfil saiu da lista, mas não deu para apagar os dados: o arquivo ${target.dbFile} continua na pasta ${dir}. ${errText(e)}` }
  }
  clearScoped(target.id)
  return vaultError ? { listed: false, message: `Os dados do perfil foram apagados, mas não deu para limpar as credenciais salvas no Acesso às Chaves: ${vaultError}` } : null
}
