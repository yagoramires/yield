# Aporte inteligente, Diagrama de notas, Perfil, Primeiro milhão e Potes: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Revisado em 2026-12-24** para a versão nova do app (Supabase, shadcn, Início = Orçamento automático, Carteira em árvore + painel, sem IA). A versão anterior deste plano usava SQLite, `Metas.tsx`, `PosRow`, `GOAL_INVESTIR` e `backup.ts`, que não existem mais.

**Goal:** entregar as 6 funcionalidades da spec num único branch: metas por classe, aporte inteligente, diagrama de notas, perfil de investidor, Primeiro milhão e potes do orçamento.

**Architecture:**
- Quatro módulos de domínio puros, cada um com teste ao lado, ficam prontos antes de qualquer tela: `src/domain/aporte.ts`, `src/domain/diagrama.ts`, `src/domain/projecao.ts` e `src/domain/potes.ts`.
- As configurações vão na tabela `meta` do Supabase (dono + chave → JSON), lidas e gravadas pelos repositórios que já existem (`src/db/repo.ts`, `src/db/orcamentoRepo.ts`). O app chama esses repositórios pela Edge Function `data` (`api.repo.x()`, `api.orcamentoRepo.x()`). Não há migração nova.
- As telas entram por último:
  - página nova `Aportar` em Investimentos, com as abas Aporte, Metas e Perguntas;
  - Nota no painel do ativo e na árvore da Carteira, com o questionário num `Dialog`;
  - card Primeiro milhão no Resumo de investimentos;
  - card Potes no Início (`Orcamento.tsx`).

**Tech Stack:** React 19 + TypeScript (Vite), Supabase (Postgres; Edge Function `data` roda os repositórios), Tauri 2 só como casca, shadcn/ui (Radix) + Tailwind 4, recharts pelo `Chart` do shadcn, vitest com PGlite (`src/db/testDb.ts`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md` (revisada em 2026-12-24). Leia a spec inteira antes de começar.

## Global Constraints

- Dinheiro sempre em `Cents` (inteiros, `src/domain/types.ts`). Sem `float` em valores guardados.
- Lógica pura em `src/domain/*.ts` ou em `src/pages/<pagina>/build.ts`, com `*.test.ts` ao lado. A tela só monta.
- Configuração na tabela `meta`, com JSON, no mesmo SQL de `saveSegmentTargets` (`src/db/repo.ts`): `INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (owner_id, key) DO UPDATE SET value = excluded.value`. **Sem migração nova.**
- As chaves novas são exatamente estas:
  - `carteira.metas_classe`
  - `diagrama.perguntas`
  - `diagrama.respostas`
  - `projecao.config`
  - `orcamento.potes`
- Ler qualquer chave nova com JSON inválido não pode quebrar: a leitura cai no padrão.
- **Telas:**
  - Só componentes de `@/components/ui/*` (shadcn) e os da casa (`PageHeader`, `KpiCard`, `Money`, `StackedBar`).
  - O `src/ui/designGuard.test.ts` falha se algum `.tsx` fora de `components/ui` tiver:
    - elemento cru (`<button`, `<input`, `<select`, `<textarea`, `<table`, `<label`, `<progress`, `<dialog`);
    - `<svg`;
    - valor arbitrário de espaçamento ou tipografia (`p-[…]`, `text-[…]`, `gap-[…]`…).
  - Gráfico só com o `Chart` do shadcn. Reaproveite `src/pages/resumoInvestimentos/Linhas.tsx`.
  - Confirmação com `AlertDialog`, nunca `confirm()`.
- **Celular:** toda tela nova funciona numa coluna só. Use `useIsMobile` (`@/hooks/use-mobile`) quando o layout mudar, como a Carteira faz.
- **Modo simples:** leia com `useViewMode() === 'simples'` (`src/ui/mode.tsx`). Só o card Potes some no simples. O Primeiro milhão esconde os campos de edição.
- Valores na tela passam por `useHideValues().brl` (`src/ui/HideValues.tsx`), para respeitar o "esconder valores".
- A marca é **yield**, minúsculo, em todo texto.
- Textos em pt-BR, no tom das telas atuais. As perguntas padrão são texto nosso, não uma cópia das perguntas do AUVP.
- Nunca sugerir venda. A soma das sugestões mais o não alocado é exatamente o aporte, centavo a centavo.
- Taxa da projeção: 10% ao ano, efetiva, sem descontar inflação. Meta padrão: R$ 1.000.000 (`100_000_000` centavos).
- Perfis prontos (% por `ClassKey`):
  - Conservador: `renda_fixa 70, FII 15, Ação 10, exterior 5`
  - Moderado: `renda_fixa 40, FII 20, Ação 25, exterior 10, cripto 5`
  - Arrojado: `renda_fixa 15, FII 20, Ação 40, exterior 20, cripto 5`
- **Potes:**
  - Os seis: `custos_fixos`, `conforto`, `metas`, `prazeres`, `liberdade`, `conhecimento`. Sem % próprio: os potes só agrupam o plano do mês que o Início já monta.
  - Padrão por bloco: `fixo` → `custos_fixos`, `guardado` → `liberdade`, `variavel` → sem pote.
- Cada tarefa fecha com `pnpm test` e `pnpm exec tsc --noEmit` verdes, e um commit.
- Trabalhar no branch `feat/aporte-diagrama`, nunca na `main`.
- **Nenhum deploy, push ou release sem o usuário pedir.** O deploy da função `data` é um passo da Tarefa 13, com autorização.

## Ordem e paralelismo

Todas as tarefas rodam no mesmo branch. Agentes em paralelo só mexem em arquivos diferentes.

| Onda | Tarefas | Depende de |
|---|---|---|
| 1 | 1 → 2 (em sequência), 3, 4 e 5 em paralelo | nada |
| 2 | 6 | 3, 4, 5 |
| 3 | 7 | 6 |
| 4 | 8 e 9 em sequência (mesmos arquivos `Aportar.tsx` e `aportar/build.ts`); 10, 11 e 12 em paralelo com elas | 7 (10, 11 e 12 só precisam da 6) |
| 5 | 13 | todas |

## Review Focus

1. **Carteira vazia ou classe com valor 0:** sem nenhuma posição, o Calcular não divide por zero. Tudo vai para "não alocado" e a tela mostra isso. O teste fica na Tarefa 2.
2. **Metas por classe que não somam 100%, ou todas zeradas:** com soma 80%, o cálculo normaliza. Com todas em 0, todo o aporte vai para "não alocado" ("defina metas por classe"). O teste fica na Tarefa 2.
3. **Aporte digitado com vírgula, "R$" ou valor ≤ 0:** o campo usa `parseMoney` (`src/pages/notas/build.ts`). Valor ≤ 0 mostra erro e não calcula. O teste fica na Tarefa 8, em `src/pages/aportar/build.test.ts`.
4. **Ticker renomeado depois de responder o questionário:** a nota continua aparecendo no ticker novo. O teste fica na Tarefa 3.
5. **Potes batem com os cards do Início:** Σ planejado = `plan$.fix + plan$.var + plan$.guard`, e Σ realizado = `real$.fix + real$.var + real$.guard`. A subcategoria herda o pote da categoria-pai. O teste fica na Tarefa 5.
6. **Função `data` desatualizada:** o app novo depende do deploy da Edge Function. O `loadAll` novo só acrescenta campos, então o app em produção continua funcionando depois do deploy. Conferir na Tarefa 13.

---

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/domain/aporte.ts` (+ `.test.ts`) | `dividirAporte` (a regra de divisão) e `sugerirAporte` (os dois níveis) |
| `src/domain/diagrama.ts` (+ `.test.ts`) | perguntas padrão, `modeloDe`, `notaDe`, `respostasDoTicker` |
| `src/domain/projecao.ts` (+ `.test.ts`) | `projecao` e `aporteMedio` |
| `src/domain/potes.ts` (+ `.test.ts`) | `POTES`, `linhasDoPlano`, `potesDoMes` |
| `src/domain/perfis.ts` | os 3 perfis prontos (só dados) |
| `src/db/repo.ts` | carrega e salva `carteira.metas_classe`, `diagrama.*` e `projecao.config` no `Dataset` |
| `src/db/orcamentoRepo.ts` | carrega e salva `orcamento.potes` no `PlanoData` (`loadPlano`) |
| `src/pages/resumoInvestimentos/build.ts` | `serieAportes`, extraída de `ResumoInvestimentos.tsx` (linhas de `invested`, `etfRf`, `rfApplied`) |
| `src/pages/aportar/build.ts` (+ `.test.ts`) | validação do campo de aporte, avisos do perfil, notas da carteira, validação de pergunta |
| `src/pages/Aportar.tsx` | página com as 3 abas |
| `src/pages/aportar/AporteTab.tsx`, `MetasTab.tsx`, `PerguntasTab.tsx` | as abas |
| `src/pages/carteira/Questionario.tsx` | `Dialog` do questionário de um ativo |
| `src/pages/carteira/Painel.tsx`, `Lista.tsx` | linha Nota no `ItemPanel` e `Badge` da nota na árvore |
| `src/pages/resumoInvestimentos/PrimeiroMilhao.tsx` | card da projeção |
| `src/pages/orcamento/Potes.tsx` | card dos potes no Início |
| `src/ui/routes.ts`, `src/ui/routes.test.ts`, `src/App.tsx` | rota `aportar` |

---

### Task 1: Divisão do aporte (`dividirAporte`)

**Files:**
- Create: `src/domain/aporte.ts`
- Test: `src/domain/aporte.test.ts`

**Interfaces:**
- Produces: `export interface ItemDivisao { key: string; currentCents: Cents; weight: number }` e `export function dividirAporte(items: ItemDivisao[], amountCents: Cents): Map<string, Cents>`. O mapa só traz itens com valor > 0.

- [ ] **Step 0: criar o branch e commitar a spec e a revisão**

```bash
git checkout main && git pull --ff-only
git checkout -b feat/aporte-diagrama
git add docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md docs/superpowers/specs/2026-12-23-aporte-diagrama-review docs/superpowers/plans/2026-12-23-aporte-diagrama.md
git commit -m "docs: spec e plano do aporte inteligente e diagrama de notas"
```

- [ ] **Step 1: escrever os testes que falham** em `src/domain/aporte.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { dividirAporte } from './aporte'

describe('dividirAporte', () => {
  it('exemplo da spec: RF 800, Ação 200, metas 50/50, aporte 200 → Ação 200', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 80000, weight: 50 }, { key: 'Ação', currentCents: 20000, weight: 50 }], 20000)
    expect(r.get('Ação')).toBe(20000); expect(r.has('renda_fixa')).toBe(false)
  })
  it('pesos diferentes: A {0, peso 2}, B {0, peso 1}, aporte 300 → 200 e 100', () => {
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 2 }, { key: 'B', currentCents: 0, weight: 1 }], 300)
    expect(r.get('A')).toBe(200); expect(r.get('B')).toBe(100)
  })
  it('proporcional à falta quando Σfaltas > aporte: A {0}, B {300}, C {0}, pesos iguais, aporte 150 → A 75, C 75', () => {
    // total 450, alvo 150 cada, faltas 150/0/150 = 300 > 150
    const r = dividirAporte([{ key: 'A', currentCents: 0, weight: 1 }, { key: 'B', currentCents: 300, weight: 1 }, { key: 'C', currentCents: 0, weight: 1 }], 150)
    expect(r.get('A')).toBe(75); expect(r.get('C')).toBe(75); expect(r.has('B')).toBe(false)
  })
  it('soma exata em centavos com divisão que não fecha (aporte 100, três faltas iguais) → 34/33/33', () => {
    const r = dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }, { key: 'b', currentCents: 0, weight: 1 }, { key: 'c', currentCents: 0, weight: 1 }], 100)
    expect([...r.values()].reduce((s, v) => s + v, 0)).toBe(100)
    expect([...r.values()].sort()).toEqual([33, 33, 34])
  })
  it('item de peso 0 entra no total mas não recebe', () => {
    const r = dividirAporte([{ key: 'dolar', currentCents: 50000, weight: 0 }, { key: 'Ação', currentCents: 0, weight: 100 }], 10000)
    expect(r.get('Ação')).toBe(10000); expect(r.has('dolar')).toBe(false)
  })
  it('item acima da meta não recebe: RF 900 peso 50, Ação 100 peso 50, aporte 100 → Ação 100', () => {
    const r = dividirAporte([{ key: 'renda_fixa', currentCents: 900, weight: 50 }, { key: 'Ação', currentCents: 100, weight: 50 }], 100)
    expect(r.get('Ação')).toBe(100); expect(r.has('renda_fixa')).toBe(false)
  })
  it('sem nenhum peso > 0 devolve mapa vazio', () => {
    expect(dividirAporte([{ key: 'a', currentCents: 100, weight: 0 }], 500).size).toBe(0)
  })
  it('aporte 0 devolve mapa vazio', () => { expect(dividirAporte([{ key: 'a', currentCents: 0, weight: 1 }], 0).size).toBe(0) })
})
```

- [ ] **Step 2: rodar e ver falhar.** `pnpm vitest run src/domain/aporte.test.ts`. Esperado: FAIL, "dividirAporte is not exported".

- [ ] **Step 3: implementar `dividirAporte`** seguindo a regra da spec (§2, "Regra de divisão"):
  1. total = Σ `currentCents` de **todos** os itens + aporte;
  2. alvo = total × peso / Σ pesos > 0;
  3. falta = max(0, alvo − atual);
  4. cada item recebe `floor(aporte × falta / Σfaltas)`;
  5. o resto vai 1 centavo por vez para as maiores faltas, desempatando pela `key` em ordem alfabética para o resultado ser determinístico.

  Retorne vazio se `amountCents <= 0` ou se nenhum peso for > 0.

- [ ] **Step 4: rodar e ver passar.** Mesmo comando. Esperado: PASS.

- [ ] **Step 5: commit** `feat(aporte): regra de divisão proporcional à falta`

---

### Task 2: Sugestão em dois níveis (`sugerirAporte`)

**Files:**
- Modify: `src/domain/aporte.ts`
- Test: `src/domain/aporte.test.ts`

**Interfaces:**
- Consumes: `dividirAporte` (Task 1); `Portfolio`/`PortfolioRow` (`src/domain/portfolio.ts`); `carteiraClasses`, `ClassKey`, `BOLSA` (`src/pages/carteira/build.ts`).
- Produces:

```ts
export type Elegibilidade = 'ok' | 'sem_nota' | 'nota_baixa' | 'sem_cotacao'
export interface SugestaoAtivo { ticker: string; valorCents: Cents; cotas: number | null; elegivel: Elegibilidade }
export interface SugestaoClasse {
  key: ClassKey; atualCents: Cents; depoisCents: Cents; pctAtual: number; pctDepois: number
  valorCents: Cents          // tudo o que foi para a classe (inclui a sobra das cotas)
  sobraCotasCents: Cents     // parte do valorCents que não vira cota inteira
  porCusto: boolean          // alguma posição entrou pelo custo
  ativos: SugestaoAtivo[]    // só nas classes da bolsa
}
export interface Sugestao { classes: SugestaoClasse[]; naoAlocado: { key: ClassKey | null; motivo: 'sem_posicao' | 'sem_elegivel' | 'sem_metas'; cents: Cents }[] }
export function sugerirAporte(p: Portfolio, metas: Partial<Record<ClassKey, number>>, notas: Map<string, number | null>, amountCents: Cents): Sugestao
```

- [ ] **Step 1: escrever os testes que falham.** Use um `Portfolio` mínimo. Copie o helper que `src/pages/carteira/build.test.ts` já usa, ou monte o objeto com os campos de `Portfolio`. Testes:
  - `soma exata: Σ valorCents das classes + Σ naoAlocado.cents === aporte` (com 3 classes e metas 50/30/20).
  - `classe com meta e sem posição vai para naoAlocado com motivo 'sem_posicao'` (meta `cripto: 10` sem cripto).
  - `posição sem cotação entra pelo custo no nível 1 e marca porCusto`: Ação com `valueCents: null, costCents: 50000` conta 50000 no `atualCents` da classe.
  - `nível 2 sem nenhuma nota: pesos iguais entre os ativos com cotação`: 2 FIIs com 0 de valor e aporte 1000, cada um com 500.
  - `nível 2 com nota: só nota > 0 recebe; sem nota e nota ≤ 0 marcados, fora do total`: A nota 3, B nota 1, C null, D −2. C sai como `sem_nota`, D como `nota_baixa`. A divisão usa só o valor de A + B.
  - `classe sem nenhum ativo elegível vai inteira para naoAlocado 'sem_elegivel'`: todos sem cotação, ou todos com nota ≤ 0.
  - `cotas = floor(valor / priceCents) e sobraCotasCents fecha a conta`: preço 1000, valor 2500, então 2 cotas e sobra 500.
  - `metas todas zeradas ou vazias → tudo em naoAlocado 'sem_metas'`.
  - `carteira vazia com metas → tudo em naoAlocado 'sem_posicao'`, sem `NaN` em nenhum `pct`.

- [ ] **Step 2: rodar e ver falhar.** `pnpm vitest run src/domain/aporte.test.ts`.

- [ ] **Step 3: implementar `sugerirAporte`.**
  - **Nível 1:**
    - Os itens são as classes de `carteiraClasses(p)`. Reaproveite o `valueCents` da classe e some o `costCents` das linhas `p.rows` com `valueCents === null` daquela classe.
    - As classes com meta > 0 e sem posição entram com `currentCents: 0`. O valor que receberem vai para `naoAlocado` com `sem_posicao`, e elas não aparecem em `classes`.
  - **Nível 2:**
    - Só para `Ação`, `FII`, `ETF`, `BDR`, usando as linhas de `p.rows` com `qty > 0`.
    - `ETF` sempre com peso igual.
    - Ação, BDR e FII seguem a regra da spec §2, "Nível 2". Os excluídos ficam fora do total.
  - Uma classe que recebeu valor mas não tem ativo elegível vai para `naoAlocado` com `sem_elegivel`, e o `valorCents` dela fica 0.
  - `pctAtual` e `pctDepois` são frações de 0 a 1, sobre o total da carteira antes e depois do aporte. Com total 0, valem 0.

- [ ] **Step 4: rodar e ver passar.**

- [ ] **Step 5: commit** `feat(aporte): sugestão por classe e por ativo`

---

### Task 3: Diagrama de notas (domínio)

**Files:**
- Create: `src/domain/diagrama.ts`
- Test: `src/domain/diagrama.test.ts`

**Interfaces:**
- Consumes: `CorporateEvent` (`src/domain/types.ts`, `kind: 'mudanca_ticker'` com `ticker` e `newTicker`).
- Produces:

```ts
export interface Pergunta { id: string; criterio: string; texto: string }
export type Modelo = 'acoes' | 'fii'
export interface Perguntas { acoes: Pergunta[]; fii: Pergunta[] }
export type Respostas = Record<string, Record<string, boolean>>   // ticker → perguntaId → sim/não
export const PERGUNTAS_PADRAO: Perguntas
export function modeloDe(assetType: string | null | undefined): Modelo | null   // Ação/BDR → 'acoes', FII → 'fii', resto → null
export function respostasDoTicker(ticker: string, r: Respostas, events: CorporateEvent[]): Record<string, boolean>
export function notaDe(resp: Record<string, boolean>, perguntas: Pergunta[]): { nota: number | null; respondidas: number; total: number }
```

- [ ] **Step 1: escrever os testes que falham:**
  - `PERGUNTAS_PADRAO tem 10 perguntas de ações e 8 de FII, ids únicos`.
  - `modeloDe`: `'Ação'→'acoes'`, `'BDR'→'acoes'`, `'FII'→'fii'`, `'ETF'→null`, `'renda_fixa'→null`, `null→null`.
  - `notaDe conta sim − não só das perguntas que existem`: 3 sim, 1 não e 1 resposta de pergunta removida dão `{ nota: 2, respondidas: 4, total: 10 }`.
  - `notaDe sem respostas → nota null`.
  - `notaDe pode ser negativa`: 1 sim e 3 não dão −2.
  - `respostasDoTicker segue mudança de ticker`: respostas em `ABCD3`, evento `ABCD3 → WXYZ3`. Pedir `WXYZ3` devolve as respostas de `ABCD3`. Se existirem respostas nos dois, as do ticker novo ganham, chave a chave.

- [ ] **Step 2: rodar e ver falhar.** `pnpm vitest run src/domain/diagrama.test.ts`.

- [ ] **Step 3: implementar.** `PERGUNTAS_PADRAO` traz textos nossos, em pt-BR, cada um com `criterio` curto (até 24 caracteres). Use os critérios listados na spec §3.
  - Ids estáveis, para a remoção funcionar: `acoes-rentabilidade`, `acoes-crescimento`… e `fii-vacancia`…
  - `respostasDoTicker` monta a cadeia de renomeações a partir dos eventos `mudanca_ticker` e junta as respostas de todos os tickers antigos que chegam no atual. Use `normalizeTicker` (`src/domain/ledger.ts`) nas comparações.

- [ ] **Step 4: rodar e ver passar.**

- [ ] **Step 5: commit** `feat(diagrama): perguntas padrão e nota por ativo`

---

### Task 4: Projeção e série de aportes

**Files:**
- Create: `src/domain/projecao.ts`
- Test: `src/domain/projecao.test.ts`
- Modify:
  - `src/pages/resumoInvestimentos/build.ts`: adiciona `serieAportes`;
  - `src/pages/resumoInvestimentos/build.test.ts`;
  - `src/pages/ResumoInvestimentos.tsx`: as linhas que montam `invested`, `etfRf` e `rfApplied` (hoje por volta da 100–104) passam a usar `serieAportes`.

**Interfaces:**
- Consumes: `investedByMonth` (mesmo arquivo), `reinvested` (`src/domain/reinvestimento.ts`), `rfAppliedByMonth` (`src/domain/rendaFixa.ts`), `Dataset` (`src/db/repo.ts`).
- Produces:

```ts
// projecao.ts
export const TAXA_PADRAO = 0.10, META_PADRAO_CENTS = 100_000_000, LIMITE_MESES = 1200
export type ResultadoProjecao =
  | { tipo: 'atingida' } | { tipo: 'chega'; meses: number } | { tipo: 'limite' } | { tipo: 'nunca' }
export function projecao(i: { inicialCents: Cents; aporteCents: Cents; taxaAnual: number; metaCents: Cents }): { resultado: ResultadoProjecao; serie: { ano: number; cents: Cents }[] }
export function aporteMedio(acumulado: Cents[] /* mais antigo primeiro, um por mês */): Cents
// resumoInvestimentos/build.ts
export function serieAportes(d: Pick<Dataset, 'trades' | 'events' | 'dividends' | 'rfMoves' | 'proventos'>, lastMonth: Month, n: number): { bolsa: Cents[]; rf: Cents[]; total: Cents[] }
```

- [ ] **Step 1: escrever os testes que falham:**
  - `projecao`:
    - inicial ≥ meta dá `atingida`;
    - aporte 0 e taxa 0 dão `nunca`;
    - inicial 0, aporte 1.000, taxa 0 e meta 12.000 dão `chega` com `meses: 12`;
    - com taxa 10% efetiva, a taxa mensal equivalente (1,1^(1/12) − 1) faz 1.000 virar 1.100 em 12 meses (±1 centavo);
    - aporte 1 centavo, taxa 0 e meta 1e9 dão `limite`;
    - a `serie` tem um ponto por ano até o fim, ou até o limite.
  - `aporteMedio`:
    - 13 pontos crescentes, de 0 a 12.000, dão 1.000;
    - série que cai (vendas) dá 0;
    - menos de 12 meses de histórico: 9 zeros e depois 1.000, 2.000, 3.000, 4.000 (13 pontos) dão 1.000. O início é o último zero antes do primeiro valor, então o aporte do primeiro mês conta;
    - série vazia, só zeros ou de 1 ponto dá 0.
  - `serieAportes`: `total[i] === bolsa[i] + rf[i]`. Com `proventos: 'saco'`, `bolsa` é igual a `investedByMonth` dos trades sem `ETF RF`. Reaproveite os helpers de `build.test.ts`.

- [ ] **Step 2: rodar e ver falhar.**

- [ ] **Step 3: implementar.**
  - `serieAportes` move para o `build.ts` o cálculo de `invested` (com o desconto do reinvestido), `etfRf` e `rfApplied` de `ResumoInvestimentos.tsx`, sem mudar o comportamento. `bolsa` = `invested`, `rf` = `rfApplied` (já com o ETF RF), `total` = a soma. Confira que `bolsaTrades` no componente é o mesmo filtro que você usa.
  - No componente, `pocketLine` passa a ser `serieAportes(...).total`. O gráfico continua igual.
  - `aporteMedio`: início = `max(0, (índice do primeiro valor > 0) − 1)`, limitado aos últimos 13 pontos. O resultado é `max(0, round((último − acumulado[início]) / (nº de meses entre eles)))`. Com menos de 2 pontos úteis, dá 0.

- [ ] **Step 4: rodar e ver passar.** `pnpm test`. A suíte do Resumo continua verde.

- [ ] **Step 5: commit** `feat(projecao): projeção do primeiro milhão e série de aportes extraída`

---

### Task 5: Potes do orçamento (domínio)

**Files:**
- Create: `src/domain/potes.ts`
- Test: `src/domain/potes.test.ts`

**Interfaces:**
- Consumes: `PlanItem`, `PlanBloco` (`src/domain/planoAuto.ts`); `VarRow` (`src/domain/orcamento.ts`); `Cents` (`src/domain/types.ts`).
- Produces:

```ts
export const POTES = ['custos_fixos', 'conforto', 'metas', 'prazeres', 'liberdade', 'conhecimento'] as const
export type Pote = typeof POTES[number]
export const POTE_LABEL: Record<Pote, string>   // 'Custos fixos', 'Conforto', 'Metas', 'Prazeres', 'Liberdade financeira', 'Conhecimento'
export type BlocoGasto = Exclude<PlanBloco, 'entrada'>
export interface LinhaPlano { bloco: BlocoGasto; categoryId: string | null; plannedCents: Cents; realCents: Cents }
/** As linhas do mês no mesmo recorte dos cards do Início: cada real uma vez só. */
export function linhasDoPlano(i: {
  fixos: PlanItem[]; variaveis: PlanItem[]; guardado: PlanItem[]
  pagoCents(it: PlanItem): Cents          // o que o lançamento que pagou o item fixo saiu (positivo); 0 se não pagou
  fixasForaDoPlano: VarRow[]             // custos().fixas
  varRows: VarRow[]                      // as linhas de variáveis que o Início soma
  guardadoMes: Map<string, Cents>        // categoria guardada → monthCents
}): LinhaPlano[]
export function poteDe(categoryId: string | null, bloco: BlocoGasto, cats: { id: string; parentId: string | null }[], potes: Record<string, Pote>): Pote | null
export interface LinhaPote { pote: Pote | null /* null = sem pote */; planejadoCents: Cents | null; realizadoCents: Cents }
export function potesDoMes(linhas: LinhaPlano[], cats: { id: string; parentId: string | null }[], potes: Record<string, Pote>): LinhaPote[]
```

- [ ] **Step 1: escrever os testes que falham.** Monte `PlanItem`s e `VarRow`s à mão, só com os campos que as funções leem.
  - `linhasDoPlano: as somas batem com os cards do Início`:
    - Σ `plannedCents` = Σ `amountCents` de fixos + variáveis + guardado;
    - Σ `realCents` = Σ `pagoCents(fixos)` + Σ `fixasForaDoPlano.realCents` + Σ `varRows.realCents` + Σ `guardadoMes`.
    - É a mesma conta do `plan$`/`real$` de `src/pages/Orcamento.tsx`.
  - `potesDoMes preserva as somas`: Σ `planejadoCents ?? 0` e Σ `realizadoCents` das `LinhaPote` (potes + sem pote) são iguais às de `linhas`.
  - `poteDe`:
    - atribuição da categoria ganha;
    - sem atribuição, herda da categoria-pai;
    - sem nenhuma, usa o padrão do bloco: `fixo → custos_fixos`, `guardado → liberdade`, `variavel → null`;
    - `categoryId null` usa o padrão do bloco.
  - `variável sem atribuição cai em sem pote (pote null)`.
  - `pote sem planejado tem planejadoCents null`, mas aparece se tiver realizado.
  - `ordem de saída`: os potes na ordem de `POTES`, e "sem pote" por último. Potes sem planejado e sem realizado não aparecem.

- [ ] **Step 2: rodar e ver falhar.** `pnpm vitest run src/domain/potes.test.ts`.

- [ ] **Step 3: implementar.**
  - `linhasDoPlano`:
    - uma linha por item de cada bloco, com `plannedCents = amountCents`. Nos `fixos`, `realCents = pagoCents(it)`;
    - mais uma linha por `fixasForaDoPlano` (`bloco: 'fixo'`, só realizado), uma por `varRows` (`'variavel'`) e uma por entrada de `guardadoMes` (`'guardado'`).
  - `potesDoMes` agrupa por `poteDe(...)`.

- [ ] **Step 4: rodar e ver passar.**

- [ ] **Step 5: commit** `feat(potes): planejado e realizado por pote sobre o plano do mês`

---

### Task 6: Persistência das chaves novas

**Files:**
- Modify: `src/db/repo.ts` (`Dataset`, `loadAll`, novas funções de salvar), `src/db/orcamentoRepo.ts` (`PlanoData`, `loadPlano`, `savePotes`)
- Create: `src/domain/perfis.ts`
- Test: `src/db/repo.test.ts`, `src/db/orcamentoRepo.test.ts`

**Interfaces:**
- Consumes: `Perguntas`, `Respostas`, `PERGUNTAS_PADRAO` (Task 3); `Pote`, `POTES` (Task 5); `TAXA_PADRAO`, `META_PADRAO_CENTS` (Task 4); `ClassKey` (`src/pages/carteira/build.ts`).
- Produces:
  - campos novos no `Dataset`: `metasClasse: Partial<Record<ClassKey, number>>`, `perguntas: Perguntas`, `respostas: Respostas`, `projecao: { metaCents: Cents; taxaAnual: number }`;
  - `saveMetasClasse(db, m)`, `savePerguntas(db, p)`, `saveRespostas(db, r)`, `saveProjecaoConfig(db, c)` em `repo.ts`;
  - `PlanoData.potes: Record<string, Pote>` e `savePotes(db, p)` em `orcamentoRepo.ts`;
  - `src/domain/perfis.ts`: `export const PERFIS: { id: 'conservador' | 'moderado' | 'arrojado'; nome: string; descricao: string; metas: Partial<Record<ClassKey, number>> }[]`, com os valores de Global Constraints.

- [ ] **Step 1: escrever os testes que falham.** Use `createTestDb()` de `src/db/testDb.ts` (PGlite com as migrations do Supabase e o dono `TEST_OWNER`), como o `repo.test.ts` já faz.
  - Banco novo: `loadAll` traz `metasClasse: {}`, `perguntas` igual a `PERGUNTAS_PADRAO`, `respostas: {}` e `projecao: { metaCents: 100_000_000, taxaAnual: 0.10 }`.
  - Ida e volta: salvar duas vezes e recarregar cada chave devolve o último valor. Isso confere o `ON CONFLICT (owner_id, key)`.
  - JSON inválido: `db.execute("INSERT INTO meta (key, value) VALUES ('diagrama.respostas', '{x')")` faz `loadAll` cair no padrão, sem lançar erro.
  - Uma `ClassKey` desconhecida salva em `carteira.metas_classe` é descartada na leitura.
  - `loadPlano` traz `potes: {}`. Salvar e recarregar devolve o mesmo valor. Um pote que não está em `POTES` é descartado na leitura.

- [ ] **Step 2: rodar e ver falhar.** `pnpm vitest run src/db/repo.test.ts src/db/orcamentoRepo.test.ts`.

- [ ] **Step 3: implementar.**
  - Uma função interna `lerJson<T>(rows, padrão, valida?)` em cada repo, que devolve o padrão com `try/catch` no `JSON.parse`.
  - Siga o estilo de `segmentTargets` (`loadAll`) e de `saveSegmentTargets` em `repo.ts`: um `db.select` a mais no `Promise.all` para cada chave.
  - No `orcamentoRepo.ts`, leia `orcamento.potes` dentro de `loadPlano`.
  - `src/server/modules.ts` já importa `repo` e `orcamentoRepo` inteiros. Nada a registrar.

- [ ] **Step 4: rodar e ver passar.** Rode `pnpm test` e `pnpm exec tsc --noEmit`. Corrija os testes e fixtures que montam `Dataset` ou `PlanoData` à mão e agora pedem os campos novos. Ache todos com `grep -rn "segmentTargets\|targets: {}" src`. Inclua o estado inicial `{ overrides: [], targets: {} }` em `Orcamento.tsx`.

- [ ] **Step 5: commit** `feat(db): chaves de metas por classe, diagrama, projeção e potes`

---

### Task 7: Rota "Aportar" e aba Metas (perfil + metas por classe)

**Files:**
- Modify:
  - `src/ui/routes.ts`: union `Route`, item em `ROUTES` depois de `carteira` com `{ route: 'aportar', label: 'Aportar', module: 'investimentos', icon: PiggyBank }`, e o `hint` de `investimentos` em `MODULES` com "carteira, aporte, notas, proventos, imposto e declaração";
  - `src/App.tsx`: mais um ramo `route === 'aportar' ? <Aportar onOpenCarteira={…} /> : …` no render;
  - `src/ui/routes.test.ts`.
- Create: `src/pages/Aportar.tsx`, `src/pages/aportar/MetasTab.tsx`, `src/pages/aportar/build.ts`, `src/pages/aportar/build.test.ts`

**Interfaces:**
- Consumes: `PERFIS` e `saveMetasClasse` (Task 6), `carteiraClasses`, `classTitle` e `ClassKey` (`src/pages/carteira/build.ts`), `useData()` (`src/state/DataProvider.tsx`: `data`, `derived.portfolio`, `api`, `reload`).
- Produces:
  - `src/pages/aportar/build.ts`: `avisosPerfil(metas: Partial<Record<ClassKey, number>>, classes: ClassKey[]): { semPosicao: ClassKey[]; semMeta: ClassKey[] }`;
  - `export function Aportar({ onOpenCarteira }: { onOpenCarteira(ticker?: string): void }): JSX.Element`, com `Tabs` internas `'aporte' | 'metas' | 'perguntas'`. A padrão é `'aporte'`.

- [ ] **Step 1: escrever os testes que falham.**
  - `routes.test.ts`: os rótulos de Investimentos passam a ser `['Resumo', 'Carteira', 'Aportar', 'Notas', 'Proventos']`, e `moduleOf('aportar') === 'investimentos'`.
  - `aportar/build.test.ts`: `avisosPerfil(PERFIS[2].metas, ['Ação','FII','ETF','renda_fixa'])` dá `semPosicao: ['exterior','cripto']` e `semMeta: ['ETF']`.

- [ ] **Step 2: rodar e ver falhar.**

- [ ] **Step 3: implementar.**
  - **Página:**
    - `PageHeader` com o título "Aportar" e o subtítulo "onde colocar o aporte do mês";
    - embaixo, `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent` do shadcn, no padrão do `ResumoInvestimentos.tsx`;
    - sem posição nenhuma na carteira, um `Card` vazio com o botão "Ir para a Carteira", como o estado vazio de `Carteira.tsx`.
  - **Aba Metas:**
    - **Perfis:** três `Card`s clicáveis (`Button variant="outline"` com o conteúdo do card), em grade `grid-cols-1 sm:grid-cols-3`. Clicar preenche o rascunho e **não salva**.
    - **Editor:** no padrão de `src/pages/carteira/Segmentos.tsx`: uma linha por classe com posição ou meta, `Label` + `Input` de %, a soma ao vivo e um `StackedBar` do rascunho.
    - **Salvar:** grava com qualquer soma. Com |soma − 100| > 0,01, mostra "as metas somam X%; o cálculo usa a proporção entre elas".
    - **Erro ao salvar:** mostra "Não foi possível salvar: …" com `errText`, como o `Segmentos.tsx` faz.
    - Os avisos de `avisosPerfil` aparecem acima do Salvar, num texto `text-s-duvida`.

- [ ] **Step 4: rodar e ver passar.** Rodar `pnpm test` (inclui o `designGuard`) e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(aportar): página com metas por classe e perfis prontos`

---

### Task 8: Aba Aporte

**Files:**
- Create: `src/pages/aportar/AporteTab.tsx`
- Modify: `src/pages/aportar/build.ts`, `src/pages/aportar/build.test.ts`, `src/pages/Aportar.tsx`

**Interfaces:**
- Consumes:
  - `sugerirAporte` (Task 2);
  - `notaDe`, `respostasDoTicker`, `modeloDe` (Task 3);
  - `aporteMedio` (Task 4) e `serieAportes(...).total` (Task 4), com o mês atual (`monthOf(todayISO())`) e `n = 13`;
  - `Dataset.metasClasse`, `perguntas`, `respostas` (Task 6);
  - `parseMoney` (`src/pages/notas/build.ts`).
- Produces:
  - `notasDaCarteira(p: Portfolio, d: Pick<Dataset, 'perguntas' | 'respostas' | 'events'>): Map<string, number | null>`;
  - `validarAporte(texto: string): Cents`, que lança `Error` com mensagem em pt-BR quando o valor é ≤ 0 ou inválido.

- [ ] **Step 1: escrever os testes que falham** em `aportar/build.test.ts`:
  - `validarAporte('R$ 1.500,50') === 150050`.
  - `validarAporte('0')` e `validarAporte('abc')` lançam erro.
  - `notasDaCarteira` dá `null` para ETF e o resultado de `notaDe` para Ação e FII.

- [ ] **Step 2: rodar e ver falhar.**

- [ ] **Step 3: implementar `AporteTab`.**
  - **Campo:** `Input` com `inputMode="decimal"`, preenchido com `aporteMedio`, arredondado para reais. Legenda "média dos seus aportes em 12 meses". Com média 0, fica vazio.
  - **Botão Calcular:** chama `sugerirAporte`. Erro de `validarAporte` aparece abaixo do campo.
  - **Resultado por classe:** um `Card` por classe:
    - título da classe (`classTitle`) e o valor sugerido;
    - atual → depois e % atual → % depois;
    - aviso "valor pelo custo: sem cotação" quando `porCusto`.
  - **Ativos (só nas classes da bolsa):**
    - num `Collapsible` aberto por padrão: `Table` no desktop e linhas empilhadas no celular (`useIsMobile`);
    - cada ativo com ticker, valor e cotas;
    - os excluídos levam um `Badge`: "sem nota: fora da sugestão", "nota ≤ 0: fora da sugestão" ou "sem cotação: fora da sugestão";
    - clicar no ticker chama `onOpenCarteira(ticker)`;
    - linha "sobra na classe" quando `sobraCotasCents > 0`.
  - **`naoAlocado`:** cada item vira uma linha com o texto do motivo:
    - `sem_posicao`: "não alocado: defina um ativo em X";
    - `sem_elegivel`: "não alocado: nenhum ativo elegível em X";
    - `sem_metas`: "não alocado: defina metas por classe", com um botão que troca para a aba Metas.
  - Valores com `useHideValues().brl`. Nada é salvo.
  - **Abrir a Carteira no ativo:** `onOpenCarteira(ticker)` abre a Carteira com o item `b:<ticker>` selecionado.
    - Em `App.tsx`, reaproveite o padrão de `carteiraClass`/`initialClass`.
    - Se `Carteira.tsx` só aceita classe, acrescente uma prop `initialItem` no mesmo estilo.

- [ ] **Step 4: rodar e ver passar.** Rodar `pnpm test` e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(aportar): cálculo do aporte na tela`

---

### Task 9: Aba Perguntas

**Files:**
- Create: `src/pages/aportar/PerguntasTab.tsx`
- Modify: `src/pages/Aportar.tsx`, `src/pages/aportar/build.ts`, `src/pages/aportar/build.test.ts`

**Interfaces:**
- Consumes: `Perguntas`, `Pergunta`, `Modelo`, `PERGUNTAS_PADRAO` (Task 3), `savePerguntas` (Task 6).
- Produces:
  - `validarPergunta(i: { criterio: string; texto: string }): { criterio: string; texto: string }`. Lança erro se algum dos dois estiver vazio depois do `trim`, ou se o `criterio` passar de 24 caracteres.
  - `novaPerguntaId(modelo: Modelo, existentes: Pergunta[]): string`, no formato `<modelo>-<n>` e sem repetir.

- [ ] **Step 1: escrever os testes que falham:** casos de `validarPergunta` (vazios, critério longo, valores com espaços nas pontas) e `novaPerguntaId` sem colisão.

- [ ] **Step 2: rodar e ver falhar.**

- [ ] **Step 3: implementar a aba.**
  - **Seletor de modelo:** `ToggleGroup type="single"` com Ações e FII.
  - **Lista:** cada pergunta mostra o critério em negrito e o texto. O menu `DropdownMenu` (⋯) tem Editar e Remover.
  - **Adicionar e Editar:** abrem um `Dialog` com `Input` (critério) e `Textarea` (texto). O erro de `validarPergunta` aparece no próprio `Dialog`.
  - **"Restaurar padrões":** pede confirmação num `AlertDialog` e grava `PERGUNTAS_PADRAO` do modelo.
  - Remover não toca em `diagrama.respostas`.

- [ ] **Step 4: rodar e ver passar.** Rodar `pnpm test` e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(aportar): editar as perguntas do diagrama`

---

### Task 10: Nota na Carteira e questionário

**Files:**
- Create: `src/pages/carteira/Questionario.tsx`
- Modify: `src/pages/carteira/Painel.tsx` (`ItemPanel`), `src/pages/carteira/Lista.tsx` (badge na linha do ativo)

**Interfaces:**
- Consumes: `modeloDe`, `notaDe`, `respostasDoTicker` (Task 3), `Dataset.perguntas`, `respostas` e `saveRespostas` (Task 6).
- Produces: `Questionario({ ticker, modelo, open, onOpenChange }: { ticker: string; modelo: Modelo; open: boolean; onOpenChange(open: boolean): void })`.

- [ ] **Step 1: escrever os testes.** Não há lógica nova: a tela usa funções já testadas. Pule para o Step 3.

- [ ] **Step 3: implementar.**
  - **No `ItemPanel`:**
    - Só quando `item.kind === 'bolsa'` e `modeloDe(item.row.assetType)` não é `null`.
    - Uma linha com o componente `Row` do próprio `Painel.tsx`: rótulo "Nota", valor `"<nota> · <respondidas>/<total>"` (ou "sem nota") e o botão "Responder" (ou "Revisar", quando já há resposta), que abre o `Questionario`.
  - **`Questionario`:**
    - Um `Dialog` com `ScrollArea`. Cada pergunta mostra o `criterio` em negrito, o `texto` e um `ToggleGroup type="single"` com Sim, Não e Pular. "Pular" apaga a resposta.
    - A nota ao vivo aparece no rodapé, ao lado do Salvar.
  - **Salvar:**
    - Grava as respostas no ticker atual com `api.repo.saveRespostas` e recarrega com `reload()`.
    - Erro: "Não foi possível salvar: …", como o resto do `Painel.tsx`.
  - **Na `Lista`:**
    - Nas linhas de Ação, BDR e FII com nota, um `Badge variant="secondary"` com a nota, no mesmo estilo dos badges que já existem ali.
    - O cálculo fica fora do render de cada linha: um `useMemo` com `Map<ticker, nota>` (pode usar `notasDaCarteira`, da Task 8, se ela já existir; senão, chame `notaDe` direto).
  - ETF e as outras classes não ganham nada.

- [ ] **Step 4: rodar.** Rodar `pnpm test` e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(carteira): nota do diagrama por ativo`

---

### Task 11: Card Primeiro milhão

**Files:**
- Create: `src/pages/resumoInvestimentos/PrimeiroMilhao.tsx`
- Modify: `src/pages/ResumoInvestimentos.tsx` (renderiza o card abaixo do card de evolução Valor/Rentabilidade)

**Interfaces:**
- Consumes:
  - `projecao`, `aporteMedio`, `TAXA_PADRAO` e `META_PADRAO_CENTS` (Task 4);
  - `serieAportes(...).total` (Task 4). Receba por prop o `total` que o `ResumoInvestimentos` já calcula, para não refazer a conta;
  - `Dataset.projecao` e `saveProjecaoConfig` (Task 6);
  - `Linhas` (`src/pages/resumoInvestimentos/Linhas.tsx`) para o gráfico.
- Produces: `PrimeiroMilhao({ patrimonioCents, aportes }: { patrimonioCents: Cents; aportes: Cents[] }): JSX.Element`.

- [ ] **Step 1: escrever os testes.** Não há lógica nova: a tela usa funções já testadas.

- [ ] **Step 3: implementar.**
  - **Valores iniciais:**
    - patrimônio = `derived.portfolio.totalValueCents`;
    - aporte = `aporteMedio(aportes)`, com a legenda "estimado pela bolsa e renda fixa".
  - **Edição:**
    - Taxa (%) e meta (R$) num `Popover` "Ajustar", com `Input`s, salvas com `saveProjecaoConfig`.
    - O aporte é editável só na hora (`Input` no mesmo `Popover`) e tem o botão "voltar à média".
    - No modo simples, sem o `Popover`.
  - **Textos das saídas** (spec §5), com `brl` do `useHideValues`:
    - "Você já passou de R$ X.";
    - "Nesse ritmo você chega em R$ X em **N anos e M meses** (mês/ano).";
    - "Mais de 100 anos nesse ritmo.";
    - "Sem aporte nem rendimento, não chega."
  - **Gráfico:** `Linhas` com a `serie` (uma série, `area`) e altura `h-40`.
  - Rodapé "valores sem descontar inflação" em `text-xs text-muted-foreground`.

- [ ] **Step 4: rodar.** Rodar `pnpm test` e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(resumo): card primeiro milhão`

---

### Task 12: Card Potes no Início

**Files:**
- Create: `src/pages/orcamento/Potes.tsx`
- Modify: `src/pages/Orcamento.tsx` (renderiza o card depois dos `PlanoBloco`)

**Interfaces:**
- Consumes:
  - `linhasDoPlano`, `potesDoMes`, `POTES` e `POTE_LABEL` (Task 5);
  - `PlanoData.potes` e `savePotes` (Task 6);
  - de dentro do `m` que o `Orcamento.tsx` já calcula no `useMemo`: `fixos`, `variaveis`, `guardado`, `paid`, `real.fixas`, `varRows`, `gStats`, `cats`, `kinds` e `plan$.ent`.
- Produces: `Potes({ linhas, cats, kinds, potes, rendaCents, onSave }: …): JSX.Element`.

- [ ] **Step 1: escrever os testes.** A lógica está na Task 5. Pule para o Step 3.

- [ ] **Step 3: implementar.**
  - **No `Orcamento.tsx`:**
    - Monte `linhasDoPlano` com o que o `m` já tem:
      - `pagoCents: it => (m.paid(it) ? -m.paid(it)!.amountCents : 0)`;
      - `fixasForaDoPlano: m.real.fixas`;
      - `varRows: [...m.varRows.values()]`;
      - `guardadoMes: new Map([...m.gStats].map(([id, s]) => [id, s.monthCents]))`.
    - É o mesmo recorte do `real$`. Se mudar um, mude o outro.
    - Esconda o card no modo simples (`useViewMode() === 'simples'`).
    - O `onSave` grava com `run('Não foi possível salvar os potes', () => api.orcamentoRepo.savePotes(p))`, como as outras escritas da tela.
  - **Card:** `Collapsible`, fechado por padrão, com o título "Potes" e uma linha de resumo.
  - **Cada pote:** uma linha com:
    - nome, planejado ("sem meta" quando `null`), realizado e restante (planejado − realizado);
    - um `Progress`;
    - "% da renda" = realizado / `rendaCents`, ou "—" com renda 0.
  - **"Sem pote":** uma linha com o botão "atribuir", que abre o editor.
  - **Editor:**
    - Um `Dialog` com um `Select` (`@/components/ui/select`) por categoria-pai (`parentId === null`) cujo `kinds` é `fixo`, `variavel` ou `guardado`.
    - As opções são "Padrão do bloco" (apaga a atribuição) e os seis potes.
    - As subcategorias herdam (`poteDe` já faz isso).
  - Valores com `Money` ou `brl`.

- [ ] **Step 4: rodar.** Rodar `pnpm test` e `pnpm exec tsc --noEmit`.

- [ ] **Step 5: commit** `feat(inicio): card de potes`

---

### Task 13: Fechamento

- [ ] **Step 1: verificar.** Rodar `pnpm test` e `pnpm build`. Esperado: tudo verde, inclusive o `designGuard`, sem erro de `tsc`.

- [ ] **Step 2: revisar no navegador.** Rodar `pnpm dev`. Conferir as telas novas no desktop e com a janela estreita (celular): Aportar (3 abas), painel do ativo com a Nota, Resumo com o Primeiro milhão e Início com os Potes.
  - As gravações só funcionam depois do Step 4.
  - Antes disso, confira só o layout e a leitura.

- [ ] **Step 3: atualizar o grafo.** Rodar `graphify update .`.

- [ ] **Step 4: deploy da função `data` (pedir autorização ao usuário antes).**
  - Comando: `npx -y supabase functions deploy data`.
  - A função nova só acrescenta campos ao `loadAll` e funções novas, então o app em produção continua funcionando.
  - Ela vai com o código deste branch, que é a `main` + esta entrega. Avisar o usuário disso.
  - Sem autorização, parar aqui e explicar que as gravações novas dão "função desconhecida" até o deploy.

- [ ] **Step 5: recompilar e abrir um app separado para teste.** Seguir a memória "rebuild-app-apos-ajustes", versão nuvem:
  - Confirmar que existe `.env.production.local` com `VITE_SUPABASE_URL` e a anon key.
  - Build com identificador e nome separados, sem os artefatos do updater: `pnpm tauri build --bundles app -c '{"identifier":"com.yagoramires.yield.aporte","productName":"yield aporte","bundle":{"createUpdaterArtifacts":false}}'`.
    - Usar `CARGO_TARGET_DIR=/tmp/yield-aporte-target`.
    - Para acelerar, clonar `src-tauri/target/release` com `cp -Rpc`.
  - Os dados estão no Supabase, então não há banco para copiar. O usuário entra com o código por e-mail.
  - Não tocar no `yield.app` principal nem em `/Applications/Yield.app`.

- [ ] **Step 6: commit dos ajustes finais e push.** Fazer o commit de qualquer ajuste final e o push do branch. **Não abrir PR** sem o usuário pedir.
