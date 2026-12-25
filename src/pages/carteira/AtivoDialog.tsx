import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { yahooSymbol } from '../../domain/ledger'
import { editCents } from '../../domain/money'
import type { ManualAsset } from '../../domain/records'
import type { Cents } from '../../domain/types'
import { errText } from '../../domain/text'
import { AMBIGUOUS_MSG, parseDecimal } from '../../import/parse'
import { cryptoSymbol } from '../../quotes/yahoo'
import { todayISO, useData } from '../../state/DataProvider'
import { DateField } from '../../ui/DateField'
import { parseMoney } from '../notas/build'

const FORM_CLASSES: Record<string, string> = { renda_fixa: 'Renda fixa', previdencia: 'Previdência', cripto: 'Cripto', dolar: 'Dólar', exterior: 'Exterior (US$)', outro: 'Outro' }

export interface AtivoForm { id?: string; name: string; assetClass: ManualAsset['assetClass']; quoteSymbol: string; quantity: string; value: string; cost: string; purchaseDate: string; sourceKey: string | null }
export const emptyForm = (cls: string | null): AtivoForm => ({ name: '', assetClass: cls && cls in FORM_CLASSES ? (cls as ManualAsset['assetClass']) : 'exterior', quoteSymbol: cls === 'dolar' ? 'BRL=X' : '', quantity: '', value: '', cost: '', purchaseDate: '', sourceKey: null })
export const formOf = (a: ManualAsset): AtivoForm => ({ id: a.id, name: a.name, assetClass: a.assetClass, quoteSymbol: a.quoteSymbol ?? '', quantity: a.quantity === null ? '' : String(a.quantity).replace('.', ','), value: a.valueCents === null ? '' : editCents(a.valueCents), cost: a.costCents === null ? '' : editCents(a.costCents), purchaseDate: a.purchaseDate ?? '', sourceKey: a.sourceKey })

/** Novo ativo à mão (exterior, dólar, cripto, renda fixa, outro) ou edição de um existente. */
export function AtivoDialog({ initial, onClose, onSaved }: { initial: AtivoForm | null; onClose(): void; onSaved(cls: string): void }) {
  return (
    <Dialog open={!!initial} onOpenChange={o => !o && onClose()}>
      {initial && <Body key={initial.id ?? 'novo'} initial={initial} onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  )
}

function Body({ initial, onClose, onSaved }: { initial: AtivoForm; onClose(): void; onSaved(cls: string): void }) {
  const { api, reload } = useData()
  const [form, setForm] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const set = (o: Partial<AtivoForm>) => setForm({ ...form, ...o })

  const ext = form.assetClass === 'exterior'
  const prev = form.assetClass === 'previdencia' // sem cotação nem quantidade: valor de hoje e aportado

  const save = async () => {
    let qty: number | null, value: Cents | null, cost: Cents | null
    try { qty = !prev && form.quantity.trim() ? parseDecimal(form.quantity) : null } catch (e) {
      return setError(e instanceof Error && e.message === AMBIGUOUS_MSG ? AMBIGUOUS_MSG : 'Quantidade em formato inválido. Use, por exemplo, 0,01 ou 1500.')
    }
    try { value = form.value.trim() ? parseMoney(form.value, 'Valor', false) : null; cost = form.cost.trim() ? parseMoney(form.cost, 'Aportado', false) : null } catch (e) { return setError(errText(e)) }
    // ticker americano vai cru para o Yahoo (yahooSymbol acrescentaria .SA)
    const symbol = prev || !form.quoteSymbol.trim() ? null : form.assetClass === 'exterior' ? form.quoteSymbol.trim().toUpperCase() : form.assetClass === 'cripto' ? cryptoSymbol(form.quoteSymbol) : yahooSymbol(form.quoteSymbol)
    if (form.assetClass === 'exterior' && (!symbol || qty === null)) return setError('No exterior, informe o ticker (como no Yahoo) e a quantidade.')
    if (ext && form.purchaseDate > todayISO()) return setError('A data da compra não pode ser no futuro.')
    if (ext && form.purchaseDate && cost === null) return setError('Informe também o aportado: é ele que entra na Evolução, no mês da compra.')
    if (!form.name.trim()) return setError('Informe o nome do ativo.')
    if (qty !== null && !(qty >= 0)) return setError('Quantidade inválida.')
    if (symbol && qty === null) return setError('Com símbolo de cotação, informe a quantidade. O valor em R$ fica como reserva para quando não houver cotação.')
    if (prev && value === null) return setError('Informe o valor de hoje da previdência.')
    if (!symbol && value === null) return setError('Informe o valor ou um símbolo de cotação com quantidade.')
    try {
      await api.repo.saveManualAsset({ id: form.id, name: form.name.trim(), assetClass: form.assetClass, currency: form.assetClass === 'exterior' || (form.assetClass === 'cripto' && symbol) ? 'USD' : 'BRL', costCents: ext || prev ? cost : null, quoteSymbol: symbol, quantity: qty, valueCents: value, updatedAt: todayISO(), purchaseDate: (ext && form.purchaseDate) || null, sourceKey: form.sourceKey })
      await reload()
      onSaved(form.assetClass)
    } catch (e) { setError(`Não foi possível salvar: ${errText(e)}`) }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{form.id ? 'Editar ativo' : 'Novo ativo'}</DialogTitle>
        <DialogDescription>Ações e FIIs da B3 entram pelas notas e pelos relatórios; aqui vão previdência, exterior, dólar, cripto e o que mais você quiser contar.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save() }}>
        <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="at-nome">Nome</Label><Input id="at-nome" autoFocus value={form.name} onChange={e => set({ name: e.target.value })} /></div>
        <div className="grid gap-1.5">
          <Label>Classe</Label>
          <Select value={form.assetClass} onValueChange={v => set({ assetClass: v as AtivoForm['assetClass'], quoteSymbol: v === 'dolar' && !form.quoteSymbol.trim() ? 'BRL=X' : form.quoteSymbol })}>
            <SelectTrigger className="w-full" aria-label="Classe"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(FORM_CLASSES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {prev ? <>
          <div className="grid gap-1.5"><Label htmlFor="at-val">Valor hoje (R$)</Label><Input id="at-val" inputMode="decimal" placeholder="0,00" value={form.value} onChange={e => set({ value: e.target.value })} /></div>
          <div className="grid gap-1.5"><Label htmlFor="at-cost">Total aportado (R$, opcional)</Label><Input id="at-cost" inputMode="decimal" placeholder="0,00" value={form.cost} onChange={e => set({ cost: e.target.value })} /></div>
          <p className="text-xs text-muted-foreground sm:col-span-2">A cada contribuição, some no aportado e atualize o valor pelo extrato. O rendimento é a diferença entre os dois.</p>
        </> : <>
        <div className="grid gap-1.5">
          <Label htmlFor="at-sym">{ext ? 'Ticker no Yahoo' : form.assetClass === 'cripto' ? 'Moeda (opcional)' : 'Cotação (opcional)'}</Label>
          <Input id="at-sym" placeholder={ext ? 'VOO, AAPL' : form.assetClass === 'cripto' ? 'BTC, ETH, SOL' : 'BRL=X'} value={form.quoteSymbol} onChange={e => set({ quoteSymbol: e.target.value })} />
        </div>
        <div className="grid gap-1.5"><Label htmlFor="at-qtd">Quantidade</Label><Input id="at-qtd" inputMode="decimal" value={form.quantity} onChange={e => set({ quantity: e.target.value })} /></div>
        {ext
          ? <div className="grid gap-1.5"><Label htmlFor="at-cost">Aportado (US$, opcional)</Label><Input id="at-cost" inputMode="decimal" placeholder="0,00" value={form.cost} onChange={e => set({ cost: e.target.value })} /></div>
          : <div className="grid gap-1.5"><Label htmlFor="at-val">Valor (R$)</Label><Input id="at-val" inputMode="decimal" placeholder="0,00" value={form.value} onChange={e => set({ value: e.target.value })} /></div>}
        </>}
        {ext && <>
          <div className="grid gap-1.5"><Label>Data da compra (opcional)</Label><DateField ariaLabel="Data da compra" value={form.purchaseDate} onChange={v => set({ purchaseDate: v })} /></div>
          <p className="text-xs text-muted-foreground sm:col-span-2">A data põe o aportado no mês certo da Evolução. Comprou em datas diferentes? Cadastre cada compra como um ativo.</p>
        </>}
        {ext && <p className="text-xs text-muted-foreground sm:col-span-2">Só ativos cotados em dólar (US$): o ticker precisa ter a cotação em US$ no Yahoo, que o app converte pelo dólar do dia. Outras moedas não são convertidas.</p>}
        {error && <p className="text-sm text-destructive sm:col-span-2" role="alert">{error}</p>}
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="submit">Salvar</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
