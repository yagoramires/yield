import { useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Caminho conferido no dashboard da Pluggy em 27/10/2026 (ver docs/roteiro-pluggy.md).
const STEPS: { title: string; url?: string; body: ReactNode }[] = [
  {
    title: 'Conecte seus bancos no Meu Pluggy',
    url: 'https://meu.pluggy.ai',
    body: <>
      <p>Crie sua conta no Meu Pluggy e conecte cada banco. Cada um pede uma autorização própria, feita no app do banco.</p>
      <p className="text-muted-foreground">É grátis e é por ele que o yield lê seus dados.</p>
    </>,
  },
  {
    title: 'Crie a conta de desenvolvedor',
    url: 'https://dashboard.pluggy.ai',
    body: <>
      <p>Cadastre-se no dashboard da Pluggy. Isso começa um teste de 15 dias.</p>
      <div className="mb-2 rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida">Termine os próximos passos dentro dos 15 dias: depois as conexões continuam lendo, mas não dá mais para adicionar bancos.</div>
    </>,
  },
  {
    title: 'Ligue o conector MeuPluggy',
    body: <>
      <p>No menu da esquerda do dashboard: <b>Dados Financeiros › Customização</b>, aba <b>Conectores</b>.</p>
      <p>Busque <b>MeuPluggy</b>. Ele aparece em <b>Conectores Diretos</b>: deixe a chave ligada e clique em <b>Salvar</b>.</p>
      <p className="text-muted-foreground">Se ele não aparecer no próximo passo, desligue “Padrão para todos selecionados”, ligue o MeuPluggy e salve de novo.</p>
    </>,
  },
  {
    title: 'Conecte o MeuPluggy na Demo',
    body: <>
      <p>Em <b>Visão Geral</b>, no item “Conecte um item demo”, clique em <b>Conectar</b>.</p>
      <p>No widget, escolha <b>MeuPluggy</b>, entre com a conta do Meu Pluggy e autorize. Repita uma vez para cada banco.</p>
    </>,
  },
  {
    title: 'Cole o Client ID e o Client Secret',
    body: <>
      <p>Em <b>Aplicações</b>, abra a sua aplicação e copie o <b>Client ID</b> e o <b>Client Secret</b>.</p>
      <p className="text-muted-foreground">Eles ficam no cofre do sistema e o yield nunca os mostra de volta. Não compartilhe: eles leem todos os seus dados.</p>
    </>,
  },
  {
    title: 'Adicione cada banco pelo itemId',
    body: <>
      <p>Na Demo, com o banco conectado, abra o menu <b>⋮</b> no canto superior direito e clique em <b>Copiar Item ID</b>.</p>
      <p>Cole aqui com um nome (ex.: Nubank) e repita para cada banco. No fim, clique em <b>Testar conexão</b>.</p>
    </>,
  },
]

const copy = (text: string) => { void navigator.clipboard?.writeText(text).catch(() => {}) }

/** Passo a passo da Pluggy numa janela. `credentials` e `addBank` são os formulários do cartão, mostrados nos passos 5 e 6. */
export function PluggyGuia({ start, done, credentials, addBank, onClose }: {
  start: number; done: boolean[]; credentials: ReactNode; addBank: ReactNode; onClose(): void
}) {
  const [step, setStep] = useState(start)
  const [copied, setCopied] = useState<string | null>(null)
  const s = STEPS[step]
  const last = step === STEPS.length - 1

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="block max-h-[calc(100%-2rem)] overflow-auto bg-card p-4 sm:max-w-[760px]">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-sm font-bold">Conectar bancos pela Pluggy</DialogTitle>
          <Button size="icon-sm" variant="ghost" aria-label="Fechar" onClick={onClose}><X aria-hidden /></Button>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">Uns 15 minutos, uma vez só. Webhooks, produção e Pagamentos do dashboard não são necessários.</p>
        <div className="mt-3.5 grid gap-4 sm:grid-cols-[220px_1fr]">
          <ol className="flex flex-col gap-0.5">
            {STEPS.map((x, i) => (
              <li key={x.title}>
                <Button type="button" variant="ghost" className={cn('h-auto w-full justify-start gap-2 px-2 py-1.5 text-left text-xs font-normal whitespace-normal text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent', i === step && 'bg-accent text-foreground hover:bg-accent dark:hover:bg-accent')} onClick={() => setStep(i)}>
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border text-2xs', (i === step || done[i]) && 'border-primary text-primary', done[i] && 'bg-primary/15')}>{done[i] ? '✓' : i + 1}</span>{x.title}
                </Button>
              </li>
            ))}
          </ol>
          <div className="min-w-0 text-sm [&_b]:text-foreground [&_p]:mb-2 [&_p]:leading-relaxed">
            <p className="text-xs text-muted-foreground">Passo {step + 1} de {STEPS.length}</p>
            <h3 className="mt-0.5 mb-2 text-base font-semibold text-foreground">{s.title}</h3>
            {s.url && (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate rounded-md border bg-input/30 px-2.5 py-1.5 font-mono text-xs select-all">{s.url}</span>
                <Button size="sm" variant="outline" onClick={() => { copy(s.url!); setCopied(s.url!) }}>{copied === s.url ? 'Copiado' : 'Copiar link'}</Button>
              </div>
            )}
            {s.body}
            {step === 4 && <div className="mt-2.5">{credentials}</div>}
            {step === 5 && <div className="mt-2.5">{addBank}</div>}
            <div className="mt-3.5 flex justify-between gap-2">
              <Button size="sm" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Voltar</Button>
              {last ? <Button size="sm" onClick={onClose}>Concluir</Button> : <Button size="sm" onClick={() => setStep(step + 1)}>Próximo</Button>}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
