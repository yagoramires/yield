# Etapa 6: Teste de compreensão

Alvo: `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md`. O leitor recebeu só o documento: sem contexto, sem padrão e sem acesso ao código. FeatureRange: 1..fim. DetailedRange: N/A.

**What this proposes**

O documento propõe adicionar ao Yield seis capacidades novas, que chegam juntas e se inspiram nas ferramentas do AUVP:
- metas percentuais por classe de ativo;
- um "aporte inteligente" que divide um valor digitado primeiro entre as classes e depois, nas classes da bolsa, entre os ativos. Isso usa uma função pura `fillGaps` do tipo "nível d'água", que nunca sugere venda e fecha a soma no centavo;
- um "Diagrama de notas": perguntas de sim/não editáveis geram uma nota por ativo (sins menos nãos), e essa nota vira o peso do ativo dentro da classe;
- três perfis prontos que preenchem as metas;
- um card "Primeiro milhão", que projeta com juros compostos quando o patrimônio chega a uma meta;
- "potes" no Orçamento, que dividem a renda líquida do mês por percentuais e mostram quanto foi gasto e quanto resta em cada pote.

Uma página nova, "Aportar", reúne aporte, metas/perfil e perguntas. A nota fica na Carteira, a projeção no Resumo de investimentos e os potes no Orçamento. Toda configuração fica na tabela `meta` (chave → JSON), sem migração nova.

**How the existing system works, per this document**

O Yield é um app Tauri + React + TS com SQLite local. Valores em dinheiro são inteiros (`Cents`), e a lógica pura fica em `build.ts`/`domain/*.ts`, com teste ao lado. Já existem:
- uma Carteira que agrupa posições em `ClassKey` (`carteiraClasses`), com valor por classe e contagem de cotações ausentes;
- metas por segmento, guardadas em `meta`;
- um Resumo de investimentos com uma série de custo acumulado (`investedByMonth`) e um gráfico que monta uma série de aporte;
- um Orçamento com renda do mês (`monthSummary.entradasCents`), linhas planejadas (fixo/parcela/meta/variável), lançamentos casados ou não com o plano (`custos()`) e um total investido (`investido()`);
- uma área "Bens" que já trata ativos vs passivos.

O sistema ainda não usa esses dados para sugerir decisões.

---

## Achados

### 1. Major: a contagem diz 5, mas são 6
- **Onde:** título, "Objetivos (os 5...)" e "Decidido pelo usuário".
- **O problema:** não fica claro se "Metas por classe" é uma entrega própria ou parte do Aporte/Perfil.

### 2. Major: "não alocado" contra a soma exata
- **Onde:** §2, Nível 1, contra os Anti-objetivos.
- **O problema:** não diz se o "não alocado" entra na soma das sugestões. Se entra, a sugestão inclui dinheiro que não vai a lugar nenhum. Se não entra, contradiz a regra de que a soma é exatamente o aporte. Também falta dizer como isso sai do `fillGaps`.

### 3. Major: "nível d'água" não está definido
- **Onde:** §2.
- **O problema:** quando o aporte é menor que a soma das faltas, há várias leituras possíveis: proporcional à falta, nivelar pela falta relativa ou nivelar pela falta absoluta. Cada uma dá um resultado diferente.

### 4. Major: nota ≤ 0 e ativo sem nota
- **Onde:** §2 Nível 2, §3 e Verificação.
- **O que fica indefinido:**
  - se o ativo sem nota fica de fora quando outros ativos da classe têm nota;
  - se os ativos excluídos entram no `fillGaps` com peso 0 (e contam no total) ou somem da lista;
  - para onde vai o dinheiro da classe quando todas as notas são ≤ 0.
- A Verificação pede um teste para esse caso, mas o comportamento esperado não está escrito.

### 5. Major: o aporte médio depende de coisas de fora do documento
- **Onde:** §5.
- **O problema:** "bolsa sem o reinvestido" e "renda fixa aplicada" só aparecem como referências a linhas de código. Também não diz o que acontece com menos de 12 meses de histórico.

### 6. Major: "meta" quer dizer coisas demais
A mesma palavra nomeia a tabela `meta`, as metas por classe, a meta do milhão, o pote `metas` e as "linhas `meta`" do Orçamento. As linhas `meta` do Orçamento nem chegam a ser explicadas.

### 7. Major: conceitos do Orçamento sem definição
- **Onde:** §6.
- **Termos usados sem explicação:** `blocoOf`, `fixo`, `parcela`, `variavel`, "casou com o plano", `custos().manual`, `investido().realCents`.
- **Dois pontos em aberto:**
  - não explica por que uma linha planejada e ainda não paga conta como "gasto";
  - a fórmula do teste não bate de forma visível com os passos 2 e 3. Não dá para saber se `realCents` já inclui `fixasCents` (contaria duas vezes) nem se inclui o manual.

### 8. Major: os potes não são definidos
Os seis potes aparecem sem explicação. Os padrões (20/10/24/10/36/0) também, e "conhecimento" com 0% parece estranho sem justificativa.

### 9. Nit: "nominal" contra a fórmula
`(1+taxa)^(1/12)−1` trata a taxa como efetiva anual, não como nominal.

### 10. Nit: casos de "nunca chega"
Além de aporte 0 com taxa 0, há patrimônio 0 com aporte 0 e o limite de 100 anos. Não diz se todos mostram a mesma mensagem.

### 11. Nit: perfis sem ETF, BDR ou dólar
Depois de aplicar um perfil, essas classes ficam com peso 0 e nunca mais recebem aporte. O documento não avisa.

### 12. Nit: o objetivo e o algoritmo divergem
O objetivo fala em dividir entre as classes "abaixo da meta". Mas, quando o aporte passa da soma das faltas, a sobra vai também para as classes que já estão na meta.

### 13. Nit: classe da bolsa sem nenhuma cotação
- O valor dessa classe fica sem destino.
- A "sobra" do arredondamento de cotas fica fora da garantia de centavo a centavo, e o documento não diz isso.

### 14. Nit: termos sem contexto
- "AUVP" não é explicado.
- "Bens", "Metas por segmento" e "Assistente de IA" aparecem sem uma frase de contexto.
- "*(decisão do Claude)*": não fica claro se essas decisões já estão aprovadas.
- "por subagents" é jargão de processo.

### 15. Nit: detalhes soltos
- A "tolerância de 0,01" não diz se são pontos percentuais.
- `diagrama.respostas` usa o ticker como chave e não diz o que acontece com o mesmo ticker em classes diferentes.

Sem bloqueios: o leitor conseguiu parafrasear todas as seções. Não conferiu nenhuma referência ao código, porque foi isolado de propósito.
