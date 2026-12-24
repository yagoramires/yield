# Metas por classe, Aporte inteligente, Diagrama de notas, Perfil, Primeiro milhão e Potes

Inspirado nas ferramentas do AUVP ([ferramentas.auvp.com.br](https://ferramentas.auvp.com.br/home)), um curso de investimentos com um app de carteira e orçamento preenchido à mão. Aqui é refeito com os dados que o yield já tem.
Data: 2026-12-23. **Revisada em 2026-12-24** para a versão nova do app: banco único no Supabase, refactor visual com shadcn, Início = Orçamento automático, Carteira em árvore + painel, sem IA.

## Por quê
- O AUVP responde "onde coloco o aporte deste mês?" e "quando chego no primeiro milhão?", mas tudo é digitado à mão e fica desatualizado.
- O yield já sabe a carteira, o quanto foi aportado mês a mês, a renda e os gastos. Falta usar isso para **decidir**, não só para mostrar.
- O usuário quer o yield "bem completo". O item favorito dele é o **Diagrama de notas** (nota por ativo vinda de perguntas de sim/não).

## Objetivos (6, entregues juntos)
1. **Metas por classe**: % alvo por classe da carteira. É a base do aporte e do perfil.
2. **Aporte inteligente**: "vou aportar R$ X". Divide o valor entre as classes conforme o que falta para a meta de cada uma e, dentro de cada classe, entre os ativos pela nota. Nunca sugere venda.
3. **Diagrama de notas**: perguntas de sim/não editáveis, com um modelo para Ações e outro para FII. Cada ativo recebe uma nota que vira o peso dele dentro da classe.
4. **Perfil de investidor**: três modelos prontos (Conservador, Moderado, Arrojado) que preenchem as metas por classe.
5. **Primeiro milhão**: projeção de quando o patrimônio investido chega numa meta (padrão R$ 1.000.000), usando os números reais.
6. **Potes do orçamento**: as categorias agrupadas em seis potes, mostrando o planejado (o plano automático do mês que o Início já monta) contra o realizado, e quanto cada pote pesa na renda.

## Fora do escopo
- Mapa de países e Ativos vs Passivos (o yield já faz este último em Bens, a área de imóveis, veículos e dívidas).
- Questionário de suitability. O perfil é só escolher um modelo.
- Metas por segmento (o % alvo por segmento dentro de uma classe, que já existe no painel da classe na Carteira, `src/pages/carteira/Segmentos.tsx`) entrando no cálculo do aporte. Elas continuam onde estão e não mudam nesta entrega.
- Sugerir um título específico de renda fixa, cripto, exterior ou dólar. Nessas classes o aporte vai só até o nível da classe.
- Mandar ordem para a corretora, ou qualquer coisa que mova dinheiro.
- Um segundo plano de orçamento: os potes não têm % próprio, só agrupam o plano que já existe.
- Qualquer coisa com IA (o app não tem mais IA).

## Anti-objetivos (falha de produto mesmo com testes verdes)
- Sugerir **vender** algo para rebalancear.
- Sugerir ativo que o usuário não tem. Só entram posições abertas.
- Valores que não fecham com o aporte digitado: **sugestões + não alocado = aporte**, centavo a centavo. A sobra do arredondamento de cotas fica dentro do valor da classe e aparece à parte.
- Obrigar a responder as perguntas para o aporte funcionar. Sem notas, ainda funciona com pesos iguais.
- Dois planos de orçamento que se contradizem na mesma tela: os totais dos potes batem com os cards Custos fixos, Custos variáveis e Guardado do Início.

## Restrições
- **Stack:** React + TS num app só, que roda no navegador (Vercel) e dentro do Tauri como casca. Banco único no **Supabase (Postgres)**. Dinheiro em `Cents` (inteiros). Testes com vitest (`pnpm test`, banco de teste em PGlite via `src/db/testDb.ts`) e `tsc` limpo (`pnpm build`).
- **Dados:** toda leitura e gravação passa pela Edge Function `data` (`supabase/functions/data`), que roda as funções de `src/db/*Repo.ts` listadas em `src/server/modules.ts`. O módulo `repo` e o `orcamentoRepo` entram inteiros, então uma função nova exportada já fica disponível. Mas ela **só funciona depois do deploy da função `data`**.
- Configurações persistidas na tabela `meta` (dono + chave → JSON), como `carteira.metas_segmento` em `src/db/repo.ts`: `INSERT … ON CONFLICT (owner_id, key) DO UPDATE`. **Sem migração nova.** A `meta` inteira já entra no export (`src/server/exportAll.ts`).
- Padrão da casa: lógica pura em `build.ts`/`domain/*.ts` com teste ao lado, e a tela só monta.
- **Visual:** componentes shadcn de `src/components/ui/*` e os da casa (`PageHeader`, `KpiCard`, `Money`, `StackedBar`), com as cores do yield. O `src/ui/designGuard.test.ts` proíbe elemento HTML cru (`button`, `input`, `select`, `table`, `label`, `progress`, `dialog`…), `svg` cru e valor arbitrário de espaçamento/tipografia (`p-[12px]`…) fora de `components/ui`. Gráficos só com o `Chart` do shadcn (recharts).
- **Celular:** o app também é usado no navegador do celular. Telas com duas colunas viram uma no celular (`useIsMobile`, `Sheet`), como a Carteira já faz.
- **Modo simples:** as mesmas telas, resumidas (`useViewMode() === 'simples'`).
- A marca é **yield**, sempre minúsculo, em todo texto.
- Textos em pt-BR, no tom das telas atuais.
- As perguntas padrão são texto **nosso**, não uma cópia das perguntas do AUVP.

## Abordagens consideradas
- **A. Tudo dentro das páginas que já existem.** Metas e aporte na Carteira, projeção no Resumo, potes no Início. Mexe pouco na navegação, mas o fluxo de decidir o aporte fica misturado com a árvore de posições, sem um lugar próprio.
- **B. Uma área "Ferramentas" separada, como no AUVP.** Não enxerga a carteira nem o orçamento, então o usuário redigita o que o app já sabe.
- **C. (escolhida)** Uma página nova "Aportar" em Investimentos, para o que é decisão: metas por classe, perfil, aporte e perguntas do diagrama. O resto fica onde os dados já moram: a nota aparece e se edita no painel do ativo na Carteira, a projeção é um card no Resumo de investimentos e os potes são um card no Início. A decisão do mês ("quanto e onde aporto") ganha um único ponto de entrada.
- Escolha do Claude. O usuário delegou a forma de implementar.

## Design

### Classes
Usa as `ClassKey` de `carteiraClasses` (`src/pages/carteira/build.ts`): `Ação`, `FII`, `ETF`, `BDR`, `renda_fixa`, `exterior`, `cripto`, `dolar`, `outro`. Os valores atuais vêm de `ClassSummary.valueCents`.

### Termos
"Meta" aparece em vários sentidos neste documento:
- **tabela `meta`**: armazenamento dono + chave → JSON do banco.
- **meta por classe**: o % alvo de uma classe da carteira (item 1).
- **meta do milhão**: o valor que a projeção quer atingir (item 5).
- **plano do mês**: o que o Início monta sozinho (`buildPlan`, `src/domain/planoAuto.ts`), com os blocos `entrada`, `fixo`, `variavel` e `guardado`, mais os ajustes do usuário.
- **pote `metas`**: objetivos, como viagem ou carro (item 6).

### Navegação
- Rota nova `aportar`, com o rótulo "Aportar" e o ícone `PiggyBank` (lucide), em Investimentos, logo depois de Carteira. Fica no módulo `investimentos`.
- Pontos a tocar:
  - o union `Route` e o array `ROUTES` em `src/ui/routes.ts`;
  - o `hint` de `investimentos` em `MODULES` (mesmo arquivo);
  - o teste `src/ui/routes.test.ts`, que confere os rótulos de Investimentos;
  - o render das páginas em `src/App.tsx`.
- O menu do celular (`src/ui/TabBar.tsx`) já cai em "Mais" acima de 6 itens. Nada a mudar lá.
- Abas da página (`Tabs` do shadcn): **Aporte** (padrão), **Metas** (perfil + metas por classe) e **Perguntas**.

### 1. Metas por classe
- `meta` chave `carteira.metas_classe` → `{ [ClassKey]: number /* % */ }`. É carregado no `Dataset` pelo mesmo caminho do `segmentTargets` (`src/db/repo.ts`, `loadAll`).
- O editor segue o de `src/pages/carteira/Segmentos.tsx`: um `Input` de % por classe e a soma ao vivo.
  - Mostra todas as classes que o usuário tem, mais as que já têm meta.
  - Salva com qualquer soma e avisa quando |soma − 100| > 0,01 ponto percentual. O cálculo normaliza pelos pesos, então a soma não precisa ser exata.
- Uma classe com meta e sem nenhuma posição aparece com o aviso "sem ativo para receber o aporte". O valor dela vai para "não alocado" (ver item 2) e nunca trava o resto.

### 2. Aporte inteligente

**Regra de divisão (usada nos dois níveis):**
- Total = soma do valor atual de **todos** os itens + aporte.
- Alvo de cada item = total × peso / soma dos pesos.
  - Os itens de peso 0 entram no total, mas têm alvo 0.
  - Por isso, uma classe sem meta (dólar, "outro"…) conta no patrimônio e não recebe nada.
- Falta = max(0, alvo − valor atual).
- Cada item recebe `aporte × falta / soma das faltas`, arredondado para baixo em centavos. Os centavos que sobram vão um a um para as maiores faltas.
- A soma das faltas é sempre ≥ aporte. Por isso ninguém passa do alvo e não existe sobra a redistribuir.
- Itens com peso ≤ 0 nunca recebem.
- **Exemplo:** RF R$ 800, Ação R$ 200, metas 50/50, aporte R$ 200. Total = 1.200, alvo = 600 cada, faltas 0 e 400. Ação recebe R$ 200.

**Sem cotação:**
- No nível 1, a posição sem cotação entra pelo **custo** (`costCents`), com o aviso "valor pelo custo: sem cotação".
- No nível 2, o ativo sem cotação sai da conta e aparece como "sem cotação: fora da sugestão".

**Nível 1 (classes):** peso = meta %. Uma classe com meta e sem posição: o valor que caberia a ela aparece numa linha "não alocado: defina um ativo em X", em vez de ser redistribuído em silêncio.

**Nível 2 (ativos, só nas classes da bolsa: Ação, FII, ETF, BDR):** peso = nota do ativo.
- Nenhum ativo da classe com nota: peso igual para todos.
- Algum com nota: entram só os de nota > 0, com peso = nota. Os outros aparecem como "sem nota" ou "nota ≤ 0: fora da sugestão", com link para o ativo na Carteira. Os excluídos (sem nota, nota ≤ 0 ou sem cotação) **não** entram no total da divisão do nível 2.
- Classe sem nenhum ativo elegível, seja qual for o motivo: o valor dela vai para "não alocado: nenhum ativo elegível em X".
- ETF não tem questionário e entra sempre com peso igual.
- Cada linha mostra a quantidade sugerida = `floor(valor / cotação)`. O que sobra do arredondamento de cotas aparece como "sobra na classe".

**Tela:**
- Campo do valor e botão Calcular. O campo vem preenchido com o **aporte médio dos últimos 12 meses** (o mesmo do item 5), arredondado para reais, com a legenda "média dos seus aportes em 12 meses". Sem histórico, vem vazio.
- Resultado: um card por classe (atual → depois, % atual → % depois, valor sugerido), com os ativos num `Collapsible` embaixo. Usar `Table` do shadcn no desktop. No celular, a mesma informação em linhas empilhadas.
- Nada é salvo.

### 3. Diagrama de notas
- `meta` `diagrama.perguntas` → `{ acoes: Pergunta[]; fii: Pergunta[] }`, com `Pergunta = { id: string; criterio: string; texto: string }`.
  - `criterio` é o rótulo curto mostrado no questionário (ex.: "Dívida"). `texto` é a pergunta inteira.
  - Sem valor salvo, usa os padrões do código. O botão "Restaurar padrões" volta aos padrões.
- `meta` `diagrama.respostas` → `{ [ticker]: { [perguntaId]: boolean } }`. Ao ler, as respostas seguem os eventos `mudanca_ticker` do ledger, como o resto do app faz.
- **Nota** = nº de "sim" − nº de "não", contando só as perguntas respondidas que ainda existem. Sem nenhuma resposta, a nota é "sem nota" (null).
- Modelo por classe: `Ação` e `BDR` usam o modelo **acoes**, `FII` usa **fii**. `ETF` não tem questionário.
- Padrões: 10 critérios para ações e 8 para FII.
  - **Ações:** rentabilidade consistente, crescimento de lucro, dividendos, endividamento baixo, liderança no setor, tempo de mercado, governança, independência de controle estatal, setor perene, porte.
  - **FII:** vacância, diversificação de imóveis ou inquilinos, qualidade da gestão, P/VP, liquidez, histórico de dividendos, localização, tipo de contrato.
  - O texto é nosso.
- **Onde se edita:**
  - **Notas:** na Carteira.
    - No painel do ativo (`ItemPanel`, `src/pages/carteira/Painel.tsx`), Ação, BDR e FII ganham a linha **Nota**, com quantas perguntas foram respondidas (ex.: "4 · 7/10"), e o botão "Responder" (ou "Revisar"). Ele abre o questionário num `Dialog`, com Sim, Não ou Pular em cada pergunta (`ToggleGroup`).
    - Na árvore (`Lista.tsx`), esses ativos mostram a nota num `Badge` ao lado do nome.
  - **Perguntas:** na página Aportar, na aba "Perguntas", por modelo. Dá para adicionar, editar, remover e restaurar os padrões.
- Remover uma pergunta não apaga as respostas guardadas. Elas só deixam de contar.

### 4. Perfil de investidor
Na página Aportar, na aba Metas, acima do editor, três cards. Clicar preenche o editor de metas, mas **não salva sozinho**. O usuário ajusta no editor antes de salvar.

Os modelos:
- Conservador: renda_fixa 70, FII 15, Ação 10, exterior 5
- Moderado: renda_fixa 40, FII 20, Ação 25, exterior 10, cripto 5
- Arrojado: renda_fixa 15, FII 20, Ação 40, exterior 20, cripto 5

Depois de aplicar um modelo, o editor mostra dois avisos:
- classes com meta e sem posição, que vão gerar "não alocado" a cada aporte;
- classes com posição e sem meta (ETF, BDR, dólar…), que não vão receber mais aporte.

### 5. Primeiro milhão
Card novo no Resumo de investimentos (`src/pages/ResumoInvestimentos.tsx`), abaixo do card de evolução.

**Entradas já preenchidas:**
- **Patrimônio investido de hoje:** `Portfolio.totalValueCents`.
- **Aporte mensal:** a média pela série que o gráfico do Resumo já monta (`ResumoInvestimentos.tsx`, as linhas de `invested`, `etfRf` e `rfApplied`). É o custo da bolsa sem os proventos reinvestidos, mais o aplicado em renda fixa. `investedByMonth` é custo **acumulado**, não o aporte do mês (`src/pages/resumoInvestimentos/build.ts`). Por isso a média é `max(0, (série[mês atual] − série[12 meses antes]) / 12)`, e as vendas já entram descontadas.
  - **Menos de 12 meses de histórico:** `(série[mês atual] − série[primeiro mês]) / nº de meses`. Sem nenhum mês, o padrão é 0.
  - Exterior e cripto ficam fora porque não têm histórico. O card diz "estimado pela bolsa e renda fixa".
- **Taxa:** 10% ao ano, efetiva, sem descontar inflação.
- **Meta:** R$ 1.000.000.

**Edição:** taxa e meta se editam, e o valor fica salvo em `meta` `projecao.config` → `{ metaCents, taxaAnual }`. O aporte também se edita, mas só na hora, sem salvar.

**Conta:** juros compostos mensais (taxa mensal equivalente à anual) e aporte no fim do mês. Limite de 100 anos.

**Saídas (texto de cada caso):**
- Já atingida: "Você já passou de R$ X."
- Chega: "Nesse ritmo você chega em R$ X em **N anos e M meses** (mês/ano)."
- Passa do limite: "Mais de 100 anos nesse ritmo."
- Aporte e taxa zerados: "Sem aporte nem rendimento, não chega."

Junto vai um gráfico de linha pequeno com o patrimônio ano a ano (`Linhas`, `src/pages/resumoInvestimentos/Linhas.tsx`, que já usa o `Chart` do shadcn), e o rodapé "valores sem descontar inflação". No modo simples, o card mostra só a frase e o gráfico, sem os campos de edição.

### 6. Potes do orçamento
Os potes **não são um segundo plano**. Eles agrupam, por categoria, o plano do mês que o Início já monta.

- `meta` `orcamento.potes` → `{ [categoryId]: pote }`. Só a atribuição de cada categoria a um pote fica salva.

**Os seis potes:**

| Pote | O que entra |
|---|---|
| `custos_fixos` | moradia e contas do mês |
| `conforto` | melhorias do dia a dia |
| `metas` | objetivos, como viagem ou carro |
| `prazeres` | lazer |
| `liberdade` | investir |
| `conhecimento` | cursos e livros |

**Pote de uma categoria:** a atribuição salva da categoria; senão, a da categoria-pai; senão, o padrão do bloco. No bloco `fixo` o padrão é `custos_fixos`, no `guardado` é `liberdade` e no `variavel` é "sem pote". Uma linha sem categoria usa o padrão do bloco. *(Decisão do Claude: assim os potes já saem úteis sem configurar nada, e o usuário só atribui os variáveis.)*

**Planejado de cada pote:** a soma do `amountCents` dos itens do plano do mês (`buildPlan`) nos blocos `fixo`, `variavel` e `guardado`, pelo pote da categoria do item. Pote sem nada planejado mostra "sem meta". As entradas não entram em pote.

**Realizado de cada pote:** os mesmos números que os cards do Início somam, cada real uma vez só.
1. **Fixos do plano:** o valor do lançamento que pagou cada item `fixo` (`custos().paid`), pela categoria do item.
2. **Fixos fora do plano:** cada linha de `custos().fixas`, pela categoria.
3. **Variáveis:** cada linha de variáveis que o Início usa (`varRows`), pela categoria.
4. **Guardado:** o `monthCents` de cada categoria guardada (`guardadoStats`), pela categoria.

**Teste da soma:**
- Σ planejado (potes + sem pote) = `plan$.fix + plan$.var + plan$.guard` do Início.
- Σ realizado (potes + sem pote) = `real$.fix + real$.var + real$.guard` do Início.

**Tela:**
- Card recolhível no Início (`src/pages/Orcamento.tsx`), depois dos blocos do plano, fechado por padrão. Escondido no modo simples.
- Cada pote mostra:
  - planejado, realizado e restante (planejado − realizado);
  - uma barra (`Progress`);
  - quanto o realizado pesa na renda prevista do mês (`plan$.ent`), por exemplo "12% da renda". Com renda 0, "—".
- Uma linha "sem pote" mostra o que ficou sem pote, com o link "atribuir".
- O editor é um `Dialog` com um `Select` por categoria-pai dos blocos fixo, variável e guardado. As opções são os seis potes mais "Padrão do bloco". As subcategorias herdam o pote da categoria-pai.

### Decisões de cálculo e alternativas rejeitadas
- **Divisão proporcional à falta.** Rejeitada: nivelar a falta relativa de todos, que dá mais conta para quase o mesmo resultado.
- **Itens de peso 0 entram no total.** Rejeitado: deixar esses itens de fora do total, o que faria as classes com meta parecerem maiores do que são.
- **Sem cotação pelo custo no nível 1.** Rejeitado: valer 0, que puxa aporte a mais para a classe. Também rejeitado: travar o Calcular, que bloqueia o mês inteiro por um ativo só.
- **Sobra de cotas fica na classe.** Rejeitada: uma segunda passada para redistribuir a sobra, porque faria um ativo passar do alvo.
- **Nota = sim − não.** Rejeitado: peso por critério, que dá mais configuração para o usuário.
- **Aporte padrão pela média da série.** Na versão antiga a fonte principal era a meta "Investir no mês". O Início novo não tem essa meta: o bloco Guardado mistura reserva e objetivos com investimento. Rejeitado também: a mediana mês a mês, porque a série é acumulada e as vendas dão meses negativos. Rejeitado também: o guardado do mês pelos lançamentos, porque com o módulo de gastos desligado não há lançamentos.
- **Pote pela categoria, com padrão por bloco.** Rejeitado: marcar o pote em cada lançamento, um trabalho manual a mais. Rejeitado também: potes com % próprio da renda, porque criariam um segundo plano (decisão do usuário).
- **Realizado igual ao dos cards do Início.** Rejeitado: recalcular o realizado de outro jeito nos potes, que poderia não bater com os cards da mesma tela.

## Riscos e limites

| Risco | Mitigação |
|---|---|
| Cotação ausente distorce o aporte. | Valor pelo custo no nível 1, ativo fora no nível 2, e aviso nos dois. |
| O perfil põe meta em classe que o usuário não tem, ou zera ETF, BDR e dólar. | Avisos no editor depois de aplicar. Nada é salvo sozinho. |
| Ativo novo sem nota fica fora da sugestão. | Linha "sem nota: fora da sugestão" com link para o ativo na Carteira. |
| Respostas guardadas por ticker se perdem na troca de código. | Seguir os eventos `mudanca_ticker` ao ler. |
| JSON inválido em alguma chave da `meta`. | A leitura cai nos padrões e não quebra a tela. |
| Meta salva para uma `ClassKey` que deixou de existir. | Ignorar na leitura. |
| App novo com a função `data` antiga: as gravações novas dão "função desconhecida" e o `loadAll` vem sem os campos novos. | Deploy da função `data` **antes** de usar o app novo. O `loadAll` novo só acrescenta campos, então o app antigo continua funcionando com a função nova. |
| Nota simples: todo critério pesa igual, e quem pula perguntas tem nota de menor módulo. | Limite aceito. A Carteira mostra quantas perguntas foram respondidas. |
| O aporte médio pela série ignora exterior e cripto. | O card diz a fonte, e o aporte é editável. |
| Projeção nominal, sem inflação. | Rodapé "valores sem descontar inflação" e taxa editável. |
| Seis entregas num plano só. | Lógica pura e testes antes de qualquer tela. Cada tarefa fecha com `pnpm test` verde. |

## Decidido pelo usuário
- As 6 entregas vão juntas, num plano único, executado por agentes em paralelo, sem fatiar por funcionalidade.
- O Diagrama de notas é o item favorito.
- Os potes são só um agrupamento das categorias e do plano atual, sem % próprio. O Início continua com um plano só.
- Banco único no Supabase. Nada de SQLite.

## Deixado para quem constrói
- Layout fino, ícones e cores, com os componentes shadcn e os tokens que o app já usa.
- A ordem das tarefas e como dividir entre os agentes, desde que a lógica pura e os testes venham antes da tela.
- Nomes e assinaturas das funções puras: a divisão do aporte, a nota, a projeção e o realizado por pote.
- O texto final das perguntas padrão.

## Verificação
- Testes unitários:
  - para a divisão do aporte: soma exata (sugestões + não alocado = aporte), nenhum valor negativo, ninguém passa do alvo, classe sem ativo, posição sem cotação pelo custo;
  - para a nota: nota ≤ 0, nenhuma nota, pergunta removida, ticker renomeado;
  - para a projeção: meta já atingida, limite de 100 anos, aporte e taxa zerados, menos de 12 meses de histórico;
  - para os potes: as duas somas do item 6, e o pote herdado da categoria-pai.
- `pnpm test` (inclui o `designGuard`) e `pnpm build` verdes.
- Deploy da função `data` (com a autorização do usuário), recompilar e abrir um app separado ("yield aporte") para o usuário testar, sem tocar no `yield.app` principal.
