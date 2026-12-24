# Etapa 8: Zoom Out intermediário

- **Alvo:** `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md`, o arquivo inteiro, já revisado depois da etapa 7.
- **Contexto:** `zoom_out_report.md`.
- **Veredito:** aprova com ressalvas. Não há Blocker. A revisão criou 2 Majors.

## Resolvido do relatório anterior
- **Zoom Out:**
  - 1: os potes não têm mais um segundo plano (mas veja M1).
  - 2: a meta "Investir no mês" é usada no aporte e na projeção, e a chave `ultimo_aporte` saiu.
  - 3: o editor segue o de Segmentos e carrega pelo `Dataset`.
  - 4: a contagem fala em 6.
  - 5: `criterio` virou o rótulo do questionário.
  - 7: o argumento das 247 linhas saiu.
  - 6 ficou só parcial (ver N1).
- **Catalyst:**
  - 1: a posição sem cotação entra pelo custo.
  - 3: rejeitado, com o motivo escrito.
  - 2 e 4: nem adotados nem rejeitados por escrito (ver N3).

## Achados

### 🟡 M1: o "planejado" dos potes não fecha com o planejado do Orçamento
- **Onde:** §6, "Planejado de cada pote".
- **O problema:**
  - O Orçamento já calcula o planejado em `spendingPlan` (`src/pages/orcamento/build.ts:31`), e o Assistente usa a mesma função.
  - Nessa função, as linhas de categorias que não contam como gasto vão para "reservado". As linhas à mão `variavel` também contam. E o `GOAL_VARIAVEIS` substitui a soma das metas por categoria.
  - A spec soma outra coisa. Com um limite dos variáveis definido, o planejado dos potes diverge do planejado que aparece no topo da mesma tela. Isso volta a ser "dois planos que se contradizem".
- **Correção:** partir de `spendingPlan`. Decidir onde entra o `GOAL_VARIAVEIS`, por exemplo numa linha "limite dos variáveis sem pote". Testar que Σ planejado dos potes = `spendingPlan().plannedCents` + `GOAL_INVESTIR`.
- **Ponto menor:** uma linha `fixo` numa categoria de investimento entra no passo 1, e o lançamento que paga essa linha entra de novo no passo 4. Isso acontece porque `investido()` não desconta o que `planned()` já casou (`src/domain/orcamento.ts:223`). O teste da soma não pega esse caso. Falta um caso de teste para ele.

### 🟡 M2: a regra de divisão contradiz o nível 2
- **Onde:** §2, "Regra de divisão" e "Nível 2".
- **O problema:**
  - A regra soma "todos os itens" no total, mas o nível 2 tira os ativos com nota ≤ 0, sem nota ou sem cotação. Não diz se esses ativos entram no total.
  - Também falta o caso da classe em que nenhum ativo é elegível, por exemplo todos sem cotação. Nesse caso o valor some, e a regra "sugestões + não alocado = aporte" quebra.
- **Correção:** dizer numa frase que, no nível 2, os ativos excluídos ficam fora do total também. E generalizar: "nenhum ativo elegível em X" vai para "não alocado", seja qual for o motivo.

### 🟢 N1: a revisão desceu de altitude de novo
O arredondamento em centavos, as fórmulas da fonte 2 e os números de linha são coisa do plano. Os números de linha envelhecem no primeiro commit.

### 🟢 N2: `src/ai/tools.ts` não usa as rotas
O arquivo não importa `Route` nem `ROUTES`. Tirar a frase.

### 🟢 N3: duas alternativas ficaram sem registro
- `investido().realCents` como fonte 2 do aporte médio.
- A segunda passada para distribuir a sobra de cotas.

Falta uma linha para cada uma em "Decisões".

### 🟢 N4: os potes seguem sendo o item mais pesado e o mais longe do tema
Não é obrigatório mexer. Se o plano único travar, é o candidato a sair para um plano separado.

## Sem achados nas adições
- "Termos".
- "Riscos e limites": coerente. O backup completo de fato copia a tabela `meta`.
- Os avisos do Perfil.
- Seguir `mudanca_ticker`.
- Não há otimização prematura.
- A lógica pura fica no padrão da casa.
