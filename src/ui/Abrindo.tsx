import type { ReactNode } from 'react'
import { LinhaAbertura } from '@/components/ui/linha-abertura'
import { Logo } from './Sidebar'

/** Trocam a cada 2,5 s; o ciclo em index.css (`.abrindo-frases`) conta com três. */
const FRASES = ['Abrindo suas contas…', 'Somando os gastos…', 'Atualizando a carteira…']

/** Tela de abertura, na cor do menu. Com `erro`, a mensagem no lugar da animação; `topo` é a faixa "Vendo como". */
export function Abrindo({ topo, erro }: { topo?: ReactNode; erro?: ReactNode }) {
  return (
    <main data-menu className="flex h-svh flex-col overflow-auto bg-sidebar px-4.5 py-4.5 text-foreground">
      {topo}
      <div className="m-auto flex w-full max-w-md animate-entra flex-col items-center gap-6 text-center">
        {!erro && <LinhaAbertura />}
        <Logo className="text-5xl" />
        {erro
          ? <div role="alert" className="rounded-2xl bg-aviso px-4 py-3 text-sm text-s-duvida">{erro}</div>
          : (
            <>
              <p role="status" className="sr-only">Abrindo dados…</p>
              <div aria-hidden className="abrindo-frases text-lg text-muted-foreground">{FRASES.map(f => <p key={f}>{f}</p>)}</div>
            </>
          )}
      </div>
    </main>
  )
}
