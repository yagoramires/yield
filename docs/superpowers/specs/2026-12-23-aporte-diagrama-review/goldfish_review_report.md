Status: resolved. O usuário escolheu (a) no E1 e "auto accept" no resto. 28 correções aplicadas, 4 recusadas e 4 cobertas por outros itens. Nenhum item contestado nem em aberto.

# Goldfish Annotated Review Report

**Target:** `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md` (full file, 1-133)
**Fonte:** `critic_report.md` (etapa 7), mais os Majors das etapas 5 e 6 que o crítico não cobriu (marcados com Z e C).

## Prioritized Findings & AI Suggestions

### [E1] [`egm-zoom-out`, etapa 5] - Severity: Major
- **Escopo:** L17, §6 Potes do orçamento.
- **Descrição:** os potes criam um segundo plano no Orçamento, em paralelo às metas em R$ por categoria (`src/pages/orcamento/Metas.tsx`, `GOAL_INVESTIR`, `GOAL_VARIAVEIS`). Os dois podem se contradizer na mesma tela.
- ***AI Suggestion:*** **ESCALATE**
- ***Justification:*** decidir se o usuário quer dois planos ou só um é uma escolha de produto, e o código não responde isso. Opções:
  - (a) os potes ficam como visão por cima das categorias, só leitura contra as metas atuais;
  - (b) os potes saem desta entrega;
  - (c) os dois planos ficam independentes, com o motivo escrito.
- ***Proposed Edit:*** depende da resposta.

### [1] [`egm-design`, `egm-structural`] - Severity: Blocker
- **Escopo:** documento inteiro. Falta a seção.
- **Descrição:** não há "Riscos e limites" com mitigação.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** novo `## Riscos e limites` antes de "Decidido pelo usuário". Cada risco com sua mitigação:
  - **Cotação ausente distorce o aporte.** Usar o custo como valor substituto (ver [3]) e avisar.
  - **Perfil com classe que o usuário não tem, ou que zera ETF/BDR/dólar.** Mostrar aviso ao aplicar (ver [5]).
  - **Ativo sem nota fica fora sem aviso.** Mostrar a linha "sem nota" (ver [4]).
  - **Respostas guardadas por ticker se perdem na troca de código.** Aplicar os eventos `mudanca_ticker` ao ler as respostas, como o resto do app já faz.
  - **JSON inválido na `meta`.** A leitura cai nos padrões e não quebra a tela.
  - **`ClassKey` salva que deixou de existir.** Ignorar na leitura.
  - **Export seletivo sem as chaves novas.** O backup completo já copia a `meta` (`src/db/backup.ts:11`). Conferir `src/pages/configuracoes/BackupExport.tsx` e incluir as chaves.
  - **Nota simples (sim − não) dá peso igual a todo critério e favorece quem pula perguntas.** É um limite aceito. A Carteira mostra quantas perguntas foram respondidas.
  - **Seis entregas num plano só.** A lógica pura e os testes vêm antes de qualquer tela, e cada tarefa fecha com `npm test` verde.
  - **Projeção em valores nominais.** O card avisa "sem descontar inflação".

### [2] [`egm-design`, `egm-style`] - Severity: Major
- **Escopo:** L57-62 e L130.
- **Descrição:** o "nível d'água" admite mais de uma leitura, e o ramo "sobra" é código morto.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Justification:*** como os alvos dos itens com peso somam `T + A`, a soma das faltas é sempre ≥ A. Então dividir **proporcional à falta** nunca passa do alvo e não precisa de ramo de sobra. É a regra mais simples com essa garantia.
- ***Proposed Edit:*** trocar as L60-61 por:
  - "Cada item recebe `A × falta / Σfaltas`, arredondado para baixo em centavos. Os centavos que sobram vão um a um para as maiores faltas. Como Σfaltas ≥ A, ninguém passa do alvo.
  - Exemplo: RF 800, Ação 200, metas 50/50, aporte 200. Alvo = 600 cada, faltas 0 e 400, então Ação recebe 200."
  - Na L130, tirar o caso "aporte maior que todas as faltas".
  - Nas alternativas, registrar a rejeitada: nivelar a falta relativa. Dá mais conta e quase o mesmo resultado.

### [3] [`egm-design`, catalyst etapa 5] - Severity: Major
- **Escopo:** L63.
- **Descrição:** no nível 1, a classe sem cotação vale menos do que devia e puxa aporte a mais.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** no nível 1, a posição sem cotação entra pelo **custo** (`costCents`), com o aviso "valor pelo custo: sem cotação". O nível 2 continua deixando o ativo de fora. Alternativa rejeitada: travar o Calcular, porque bloquearia o mês inteiro por um ativo só.

### [4] [`egm-design`, comprehension] - Severity: Major
- **Escopo:** L68-69 e L77.
- **Descrição:** ativo sem nota numa classe onde outros têm nota; e o que fazer quando todas as notas são ≤ 0.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** trocar as L68-69 por:
  - "Nenhum ativo com nota: peso igual para todos.
  - Algum com nota: entram só os de nota > 0, com peso = nota. Os outros aparecem como 'sem nota' ou 'nota ≤ 0: fora da sugestão', com link para o questionário.
  - Todos com nota ≤ 0: o valor da classe vai para 'não alocado: nenhum ativo com nota positiva em X'.
  - Os excluídos **não** entram no `fillGaps` do nível 2."

### [5] [`egm-design`, comprehension] - Severity: Major
- **Escopo:** L84-87.
- **Descrição:** os perfis não batem com a carteira real.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** acrescentar:
  - "Ao aplicar um perfil, o editor mostra dois avisos: classes com meta e sem posição ('não alocado' a cada aporte) e classes com posição e sem meta (não recebem mais). O usuário ajusta antes de Salvar."
  - Trocar "editáveis depois" por "o usuário ajusta no editor antes de salvar".

### [6] [`egm-design`, catalyst etapa 5] - Severity: Major
- **Escopo:** L106 e L112.
- **Descrição:** linha planejada que ainda não foi paga conta como "gasto".
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Justification:*** separar pago de não pago esbarra no caso `waiting` (`orcamento.ts:185`). Renomear a coluna é mais simples e diz a verdade.
- ***Proposed Edit:*** a coluna se chama **"comprometido"** (planejado + o que saiu fora do plano), não "gasto". O restante é planejado menos comprometido. Alternativa rejeitada: separar pago de não pago via `custos().paid`.

### [7] [`egm-design`, `egm-structural`] - Severity: Major
- **Escopo:** L40-44 e as marcas "decisão do Claude".
- **Descrição:** as alternativas rejeitadas não estão registradas.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** nova subseção `### Decisões de cálculo e alternativas rejeitadas`, uma linha cada:
  - divisão proporcional à falta, contra nivelar a falta relativa;
  - itens de peso 0 entram no total, contra ficar fora (ficar fora inflaria as classes com meta);
  - nota = sim − não, contra pesos por critério (mais configuração para o usuário);
  - aporte médio pela meta "Investir no mês" ou pela série de 12 meses, contra a mediana (ver [Z2]);
  - pote pela categoria, contra pote por lançamento (exigiria marcar cada gasto);
  - sem cotação pelo custo, contra travar o Calcular.
- Na L42, trocar "repete o problema" por "não enxerga a carteira nem o orçamento, então o usuário redigita tudo".
- Na L44, trocar por "Escolha do Claude: o usuário delegou a forma de implementar."

### [8] [`egm-structural`, `egm-style`, `egm-design`] - Severity: Major
- **Escopo:** L1, L11, L120.
- **Descrição:** a contagem diz 5, mas são 6.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** título: "Metas por classe, Aporte inteligente, Diagrama de notas, Perfil, Primeiro milhão e Potes". L11: "Objetivos (6, entregues juntos)". L120: "As 6 entregas…".

### [9] [`egm-structural`] - Severity: Major
- **Escopo:** L110-111.
- **Descrição:** lista aninhada errada.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** tirar a indentação das duas linhas, que passam para o nível de seção.

### [10] [`egm-style`, comprehension] - Severity: Major
- **Escopo:** L105-111.
- **Descrição:** os termos dos passos não batem com a soma do teste.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** a soma do teste passa a ser "Σpotes + sem pote = (1) Σ linhas `fixo`+`parcela` do mês + (2) Σ `custos().fixas[].realCents` + Σ `custos().variaveis[].realCents` + (3) Σ `custos().manual[].amountCents` + (4) `investido().realCents`". Também explicar que `custos().realCents` já é (2, variáveis) + (3), por isso não aparece somado à parte.

### [11] [`egm-style`] - Severity: Major
- **Escopo:** L53.
- **Descrição:** a unidade da tolerância.
- ***AI Suggestion:*** **PROPOSE FIX**, absorvido por [Z3].
- ***Proposed Edit:*** "|soma − 100| ≤ 0,01 ponto percentual".

### [12] [`egm-style`, `egm-design`] - Severity: Major
- **Escopo:** L94 e L97.
- **Descrição:** "nominal" contra uma fórmula de taxa efetiva.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** "taxa: 10% ao ano, efetiva, sem descontar inflação". O card mostra "valores sem descontar inflação".

### [13] [`egm-style`, `egm-structural`] - Severity: Major
- **Escopo:** L93.
- **Descrição:** um bullet com coisas demais.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** quebrar em sub-bullets: fonte, fórmula, exclusões e aviso, menos de 12 meses (ver [C1]). A instrução de extrair o cálculo para função pura vai para "Deixado para quem constrói".

### [Z2] [`egm-zoom-out`, etapa 5] - Severity: Major
- **Escopo:** L72 e L93.
- **Descrição:** a meta "Investir no mês" (`GOAL_INVESTIR`) já existe e não é usada.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:***
  - O campo do aporte vem preenchido com `GOAL_INVESTIR` do mês, se existir. Senão, fica vazio. Sai a chave `carteira.ultimo_aporte`.
  - Na projeção, o aporte padrão é `GOAL_INVESTIR`, se existir. Senão, a média pela série. O card diz qual fonte usou.

### [Z3] [`egm-zoom-out`, etapa 5] - Severity: Major
- **Escopo:** L53.
- **Descrição:** o editor de metas por classe tem uma regra diferente do editor de Segmentos.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Justification:*** o `fillGaps` divide por Σweight, então não exige 100% exato. Seguir o padrão de Segmentos deixa os dois editores iguais.
- ***Proposed Edit:*** "Segue o editor de `src/pages/resumoInvestimentos/Segmentos.tsx`. Salva com qualquer soma e avisa quando |soma − 100| > 0,01 p.p. O cálculo normaliza pelos pesos. `metas_classe` é carregado no `Dataset` como o `segmentTargets` (`src/db/repo.ts:47`)."

### [C1] [`egm-comprehension`, etapa 6] - Severity: Major
- **Escopo:** L93.
- **Descrição:** não diz o que fazer com menos de 12 meses de histórico.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** "Com menos de 12 meses, usa os meses disponíveis: (série[hoje] − série[primeiro mês]) / nº de meses. Com menos de 1 mês, o aporte padrão é 0."

### [C2] [`egm-comprehension`, etapa 6] - Severity: Major
- **Escopo:** §6 e o documento inteiro.
- **Descrição:** "meta" tem cinco sentidos, e os potes não têm definição.
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** um bloco "Termos" logo depois de "### Classes":
  - "tabela `meta` = armazenamento chave → JSON";
  - "meta por classe = % alvo";
  - "linhas `meta` do Orçamento = aplicações planejadas";
  - "pote `metas` = gastos com objetivos (viagem, carro)".
  - Mais uma linha por pote: custos_fixos = moradia e contas; conforto = melhorias do dia a dia; prazeres = lazer; liberdade = investir; conhecimento = cursos e livros. O padrão 20/10/24/10/36/0 vem do modelo do AUVP, e o usuário ajusta.

### [26] [`egm-design`] - Severity: Nit
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** a Navegação lista os pontos a tocar: o union `Route` (`src/ui/routes.ts:3`), `ROUTES`, o switch em `src/App.tsx`, o `hint` de `MODULES`, e conferir `src/ai/tools.ts`.

### [27] [`egm-design`] - Severity: Nit
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** anti-objetivo da L30: "sugestões + não alocado = aporte, centavo a centavo. A sobra de cotas fica dentro do valor da classe e aparece à parte."

### [23] [`egm-style`] - Severity: Nit
- ***AI Suggestion:*** **PROPOSE FIX**
- ***Proposed Edit:*** as saídas da L98 viram uma lista com o texto de cada uma:
  - já atingida;
  - chega em N anos e M meses;
  - passa de 100 anos ("mais de 100 anos nesse ritmo");
  - aporte e taxa zerados ("sem aporte nem rendimento, não chega").

### [15], [16], [17], [20], [25], [30], [Z5] - Severity: Nit
- ***AI Suggestion:*** **PROPOSE FIX**, todos baratos:
  - [15] caminho completo `src/pages/ResumoInvestimentos.tsx` e a URL como link;
  - [16] mover Navegação para logo depois de Classes;
  - [17] tirar "Execução única…" da L4, que já está na L120;
  - [20] "10 critérios" e "8 critérios";
  - [25] título "(falha de produto mesmo com testes verdes)" e "Recompilar e reabrir o Yield.app";
  - [30] trocar o item da L126 pelo fato do `backup.ts:11`, mais a tarefa de conferir o export seletivo;
  - [Z5] `criterio` passa a ter uso: é o rótulo curto mostrado no questionário.

### [14], [18], [19], [21→7], [22→5], [24→7], [28→1], [29→12] - Severity: Nit
- ***AI Suggestion:*** **DECLINE**, ou já coberto por outro item:
  - [14] formato misto (parágrafo ou bullet) não atrapalha a leitura;
  - [18] "bem completo" são as palavras do próprio usuário sobre o porquê, e fica;
  - [19] a repetição de "o texto é nosso" é proposital, perto de onde as perguntas são escritas;
  - os demais são resolvidos pelos itens indicados na seta.

## Resumo
- 1 ESCALATE (E1).
- 18 PROPOSE FIX Blocker/Major.
- 10 PROPOSE FIX Nit.
- 4 DECLINE e 4 cobertos por outros itens.
- 0 CONTEST.
