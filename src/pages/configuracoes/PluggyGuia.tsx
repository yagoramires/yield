import { useState, type ReactNode } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Caminho conferido no guia do Pluggy Passport em 28/12/2026 (ver docs/roteiro-pluggy.md). Link novo aqui entra também em src-tauri/capabilities/default.json.
const STEPS: { title: string; url: string; open: string; body: ReactNode }[] = [
  {
    title: 'Conecte seus bancos no Pluggy Passport',
    url: 'https://passport.pluggy.ai/connections',
    open: 'Abrir o Pluggy Passport',
    body: <>
      <p>Crie sua conta no Pluggy Passport (o antigo Meu Pluggy) e conecte cada banco na <b>Carteira</b>. Cada um pede uma autorização própria, feita no app do banco.</p>
      <p className="text-muted-foreground">É grátis para ler os seus próprios dados, com até 5 bancos por pessoa.</p>
    </>,
  },
  {
    title: 'Crie o acesso e cole as chaves',
    url: 'https://passport.pluggy.ai/acesso-api',
    open: 'Abrir o Acesso via API',
    body: <>
      <p>Em <b>Acesso via API</b>, confirme seu CPF e crie um time pessoal, se ele pedir. Marque os bancos que o yield vai ler e clique em <b>Criar acesso</b>.</p>
      <p>Copie o <b>Client ID</b> e o <b>Client Secret</b> e cole aqui embaixo.</p>
      <div className="mb-2 rounded-md border border-s-duvida/30 bg-s-duvida/10 px-3 py-2 text-sm text-s-duvida">O Client Secret só aparece uma vez e vale 180 dias. Quando vencer, gere outro na mesma página e troque aqui.</div>
      <p className="text-muted-foreground">Eles ficam no cofre e o yield nunca os mostra de volta. Não compartilhe: eles leem todos os seus dados.</p>
    </>,
  },
  {
    title: 'Adicione cada banco pelo itemId',
    url: 'https://passport.pluggy.ai/acesso-api',
    open: 'Abrir o Acesso via API',
    body: <>
      <p>Na mesma página, em <b>Conexões na API</b>, espere o banco ficar como <b>Disponível na API</b> e copie o <b>itemId</b> logo abaixo dele.</p>
      <p>Cole aqui com um nome (ex.: Nubank) e repita para cada banco. No fim, clique em <b>Testar conexão</b>.</p>
      <p className="text-muted-foreground">Criou suas chaves no dashboard da Pluggy, pelo caminho antigo? Copie o itemId de lá, na Demo: os do Passport só funcionam com as chaves do Passport.</p>
    </>,
  },
]

/** Passo a passo da Pluggy numa janela. `credentials` e `addBank` são os formulários do cartão, mostrados nos passos 2 e 3. */
export function PluggyGuia({ start, done, credentials, addBank, onClose }: {
  start: number; done: boolean[]; credentials: ReactNode; addBank: ReactNode; onClose(): void
}) {
  const [step, setStep] = useState(start)
  const s = STEPS[step]
  const last = step === STEPS.length - 1

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="block max-h-[calc(100%-2rem)] overflow-auto bg-card p-4 sm:max-w-[760px]">
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="text-sm font-bold">Conectar bancos pela Pluggy</DialogTitle>
          <Button size="icon-sm" variant="ghost" aria-label="Fechar" onClick={onClose}><X aria-hidden /></Button>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">Três passos, tudo no site da Pluggy. Deixe o app do banco à mão para autorizar.</p>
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
            <Button size="sm" variant="outline" className="mb-2" asChild><a href={s.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{s.open}</a></Button>
            {s.body}
            {step === 1 && <div className="mt-2.5">{credentials}</div>}
            {step === 2 && <div className="mt-2.5">{addBank}</div>}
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
