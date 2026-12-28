<p align="center">
  <img src="public/icon-192.png" width="92" alt="Ícone do yield.">
</p>

<h1 align="center">yield.</h1>

<p align="center">
  <strong>Quanto sobra depois de pagar as contas? Onde está o dinheiro que você guardou?</strong><br>
  Organize o orçamento, confira gastos e acompanhe investimentos e imposto de renda<br>
  no navegador, no celular ou no app para macOS e Windows.
</p>

<p align="center">
  <a href="#primeiro-acesso">Primeiro acesso</a> ·
  <a href="#inicio">Orçamento</a> ·
  <a href="#gastos">Gastos</a> ·
  <a href="#investimentos">Investimentos</a> ·
  <a href="#ir">Imposto de Renda</a> ·
  <a href="#desenvolvimento">Rodar localmente</a>
</p>

![Tour do yield. Do orçamento do mês à simulação de aporte, aos impostos e às configurações](docs/screenshots/yield.gif)

> Todas as imagens usam dados fictícios. [Abrir o tour em tamanho original](docs/screenshots/yield.gif) ou consultar cada tela nas seções abaixo.

## Como usar este guia

O **Início** reúne o plano do mês. Se um valor chamar a atenção, abra **Gastos** para descobrir a origem. Em **Investimentos**, acompanhe o que já comprou e simule o próximo aporte. A área **Mais** reúne o imposto de renda, os bens, o acompanhamento de outras pessoas e os ajustes da conta.

| Quero… | Onde ir |
| --- | --- |
| Entrar, escolher as áreas e proteger o acesso | [Primeiros passos](#primeiro-acesso) · [Celular e modos de uso](#celular) |
| Planejar o mês e entender a sobra | [Início](#inicio) · [Fontes de renda](#renda) |
| Entender uma alta nos gastos | [Resumo de gastos](#gastos) · [Lançamentos](#lancamentos) |
| Rever cobranças e automatizar a classificação | [Assinaturas](#assinaturas) · [Categorias](#categorias) |
| Acompanhar a evolução dos investimentos | [Resumo de investimentos](#investimentos) · [Carteira](#carteira) · [Aportar](#aportar) |
| Conferir operações e recebimentos | [Notas](#notas) · [Proventos](#proventos) |
| Conferir DARFs e preparar os dados do ano | [Mês a mês](#ir) · [Pré-declaração](#declaracao) |
| Registrar um veículo, imóvel ou financiamento | [Bens](#bens) |
| Acompanhar alguém ou gerenciar um convite | [Pessoas](#pessoas) · [Configurações](#ajustes) |
| Trazer dados de bancos e corretoras | [Conexões](#conexoes) · [Arquivos aceitos](#arquivos) |
| Trabalhar no projeto | [Arquitetura](#arquitetura) · [Ambiente local](#desenvolvimento) · [Testes](#testes) · [Deploy](#deploy) |

<a id="primeiro-acesso"></a>
## Primeiro acesso

O cadastro é por convite. Use o e-mail convidado para receber um **código de seis dígitos**. No navegador e na versão instalada pelo navegador, também dá para entrar com Google. No app de desktop, use o código enviado por e-mail.

1. Em **Você**, escolha o que quer acompanhar entre gastos, orçamento, investimentos e bens.
2. Em **Renda**, cadastre uma fonte de receita. Em **Contas**, conecte os serviços ou importe arquivos. Você pode pular essas etapas e voltar a elas depois.
3. Confira as escolhas em **Pronto** e selecione **Abrir o yield**. O tour apresenta os controles principais. Para repeti-lo, abra **Configurações → Primeiros passos → Rever tour**.

<p align="center">
  <img src="docs/screenshots/login.png" width="30%" alt="Entrada com Google ou código por e-mail">
  <img src="docs/screenshots/setup.png" width="30%" alt="Escolha das áreas na primeira etapa da configuração">
  <img src="docs/screenshots/bloqueio.png" width="30%" alt="Teclado numérico para desbloquear o app neste aparelho">
</p>

**Bloqueio do app.** No navegador ou na PWA, abra **Configurações → Bloqueio do app → Criar PIN**. O PIN de quatro dígitos vale naquele aparelho e volta a ser pedido ao abrir o app ou depois de mais de um minuto fora dele. Em aparelhos compatíveis, ative o desbloqueio com Face ID ou digital. Se esquecer o PIN, use a opção de entrar novamente por e-mail. O bloqueio protege a tela e a sessão continua vinculada à conta.

<a id="celular"></a>
### No celular e no computador

No celular, use a opção de instalar o site ou adicionar à tela de início do navegador. A barra inferior dá acesso a **Início**, **Gastos**, **Investimentos** e **Mais** conforme as áreas habilitadas. **Mais** abre a navegação completa. No computador, o menu lateral pode ser recolhido.

<p align="center">
  <img src="docs/screenshots/celular-inicio.png" width="30%" alt="Sobra após pagar as contas no celular em tema claro">
  <img src="docs/screenshots/celular-lancamentos.png" width="30%" alt="Busca e filtros na lista de lançamentos no celular em tema escuro">
  <img src="docs/screenshots/celular-investimentos.png" width="30%" alt="Patrimônio e evolução dos investimentos no celular">
</p>

- **Simples e avançado** compartilham o menu. Use o botão de estrelas ou de velocímetro ao lado do tema para trocar de modo. As capturas de computador deste guia usam o avançado, que mostra também os **Potes**, o **Mapa do mês** e os filtros de **Notas**.
- **Abas do menu** controla quais áreas aparecem no aparelho. Procure por “abas” na busca de Configurações se a opção estiver oculta no modo simples. Para ver **Imposto de Renda** em **Mais**, mantenha **Investimentos** habilitado. **Pessoas** depende da permissão de gestor.
- Use o **olho** para ocultar valores e o controle de **tema** para alternar entre escuro, claro e o tema do sistema. O indicador de sincronização mostra quando as fontes foram consultadas.

<a id="inicio"></a>
## Início · orçamento do mês

Com os saldos bancários disponíveis, o **Início** mostra quanto sobra depois de pagar as contas do mês. O cálculo soma ao saldo atual as entradas pendentes e desconta as faturas abertas, os custos fixos a pagar e o que falta guardar. Uma parcela já incluída na fatura entra uma única vez. Sem saldo bancário, o app calcula a sobra a partir do plano e dos valores realizados.

![Início com saldo após as contas, entradas, custos, valor guardado e DARFs a vencer](docs/screenshots/orcamento.png)

Na imagem, há **R$ 8.274,35** nas contas e **R$ 1.420,69** de fatura aberta. Sobram **R$ 6.853,66**. Gastos variáveis futuros ainda podem reduzir esse valor. Abra **Ver bancos** para conferir os saldos e **Custos variáveis** para acompanhar os limites por categoria.

| Bloco | Como ler |
| --- | --- |
| **Entradas** | Compare as fontes de renda previstas com o dinheiro que entrou. Transferências identificadas entre contas próprias ficam de fora. |
| **Custos fixos** | Confira cobranças recorrentes, assinaturas, financiamentos e parcelas. Abra uma linha para investigar o que já foi pago e o que saiu fora do plano. |
| **Custos variáveis** | Compare cada categoria com o limite planejado. A média dos últimos três meses ajuda a estimar o próximo valor. |
| **Guardado** | Acompanhe o que foi separado para investimentos e reservas. É possível definir um objetivo total para uma categoria. |
| **Potes** | Reagrupe as categorias em Custos fixos, Conforto, Metas, Prazeres, Liberdade financeira e Conhecimento. Compare o planejado, o realizado e a parcela da renda em cada grupo. |

O plano se monta a partir dos dados disponíveis. Use **Editar plano** para ajustar as linhas. Por padrão, uma mudança vale do mês selecionado em diante. Para uma exceção, escolha a opção de aplicar só naquele mês. **Voltar ao automático** remove o ajuste manual.

Em **Precisa de você**, abra os avisos para resolver pendências, como lançamentos sem categoria ou uma DARF a vencer. Se já antecipou as parcelas do cartão, **Quitar tudo** retira do plano as que faltam cobrar e mantém as anteriores. Dá para desfazer essa marcação.

<a id="gastos"></a>
## Gastos

### Resumo de gastos

Escolha um mês no topo. No mês atual, a comparação usa o mesmo intervalo do mês anterior. Assim, o dia 26 de dezembro é comparado com os primeiros 26 dias de novembro.

![Resumo com gastos por categoria, comparação mensal e histórico da categoria selecionada](docs/screenshots/resumo-gastos.png)

- Em **Pra onde foi o dinheiro**, selecione uma categoria para ver seu peso, o histórico de seis meses e a diferença em reais. Use **Ver lançamentos** para conferir as compras.
- No modo avançado, alterne entre **Maior gasto** e **O que mais mudou**. Uma categoria pequena pode explicar boa parte do aumento do mês.
- No **Mapa do mês**, o tamanho do bloco representa quanto saiu e a cor indica a direção da mudança. A lista de maiores gastos permite localizar compras individuais.

Pagamento de fatura, transferências identificadas e valores destinados a Guardado ficam fora do total de gastos. A compra no cartão já entra quando aparece no extrato.

<a id="lancamentos"></a>
### Lançamentos

Conta e cartão aparecem juntos, por dia. Cada compra mostra o estabelecimento, a origem, a categoria e o valor. Combine a busca por descrição com os filtros de entrada ou saída, conta e categoria. **Limpar filtros** volta à lista do mês.

![Lançamentos de dezembro agrupados por dia, com filtros de conta e categoria](docs/screenshots/lancamentos.png)

<details>
<summary><strong>Por que a busca por “Mercado” mostra menos que a categoria Mercado?</strong></summary>

A busca encontra três compras no **Mercado Verde**, que somam **R$ 913,29**. O filtro da categoria também inclui a **Feira do Parque**. Por isso o resumo mostra **R$ 1.115,69**.

![Busca por Mercado com três dos 33 lançamentos e total das saídas filtradas](docs/screenshots/busca.png)

</details>

Clique na categoria de uma compra para corrigi-la. Se quiser repetir a escolha quando a descrição voltar a aparecer, marque **Fazer isso sempre**. Um apelido ajuda a reconhecer uma cobrança sem perder o texto original do extrato.

<a id="assinaturas"></a>
### Assinaturas

O yield procura cobranças mensais e anuais. Quando aparecer uma sugestão, confirme com **É assinatura** ou descarte com **Não é**. Compras parceladas são tratadas separadamente.

![Seis assinaturas com custo mensal e anual, participação de cada serviço e próximas cobranças](docs/screenshots/assinaturas.png)

**Adicionar assinatura** permite cadastrar uma cobrança antes de ela aparecer. Informe o nome, os termos que aparecem no extrato, o valor, a data e a frequência. Quando a cobrança chega, o app atualiza a data e o valor.

O menu de cada cartão permite consultar os lançamentos, editar o cadastro manual ou dar um apelido à cobrança detectada. Em uma assinatura automática, use **Atualizar valor** para antecipar um reajuste. **Cancelei** registra o cancelamento no yield. O cancelamento do serviço é feito com o fornecedor.

Se a última cobrança de uma assinatura detectada tiver estorno, mesmo parcial, e a próxima estiver atrasada há mais de dez dias, o yield sinaliza o estorno e retira a assinatura do plano automático.

<a id="categorias"></a>
### Categorias

Busque uma categoria ou regra, escolha cor e ícone e defina como as compras entram no orçamento. As opções são **Custo fixo**, **Custo variável**, **Guardado** e **Fora do plano**.

![Moradia com uma subcategoria para condomínio, regras por descrição e tratamento no plano](docs/screenshots/categorias.png)

Uma categoria pode reunir subcategorias. Em **Moradia**, por exemplo, deixe o aluguel diretamente na categoria e crie **Condomínio** para acompanhar esse custo à parte. Use **+ regra** para associar um trecho do extrato ao destino certo. Se duas regras coincidirem, o texto mais específico tem prioridade. A escolha manual de um lançamento prevalece sobre as regras.

<a id="investimentos"></a>
## Investimentos

### Resumo de investimentos

Quanto da evolução veio de dinheiro novo e quanto veio da valorização? Em **Evolução**, alterne entre **Valor**, **Aportes**, **Resultado** e **Rentabilidade**. Compare os últimos três ou doze meses, cinco anos ou todo o período disponível.

![Resumo dos investimentos com patrimônio, resultado, proventos e evolução do valor frente ao investido](docs/screenshots/resumo-investimentos.png)

Na carteira de exemplo, **R$ 92.207,80** investidos chegaram a **R$ 105.527,10**. A diferença de **R$ 13.319,30** aparece em Resultado. Proventos e juros ficam em destaque separado para você ver o efeito dos recebimentos sobre o retorno total.

- **Onde está** divide o patrimônio por classe. A tela também mostra as maiores posições, as movimentações do mês e quanto dos gastos a renda passiva cobre.
- **Rentabilidade** permite comparar o desempenho da bolsa com índices como CDI e Ibovespa. O histórico de valor tem cobertura diferente da posição atual. Previdência, cripto e dólar entram no patrimônio de hoje, mas ficam fora dessa série.
- Em **Primeiro milhão → Ajustar**, altere a meta e a taxa anual. Teste outro aporte mensal só nesta visita ou volte à média. A opção de descontar a inflação mostra o efeito dela na projeção.

<a id="carteira"></a>
### Carteira

Selecione uma classe e depois um ativo. O painel mostra a participação na classe, a quantidade, o custo, o preço médio, a cotação, o resultado e os proventos quando aplicáveis. No celular, a seleção e o detalhe ficam em etapas para aproveitar a largura da tela.

![Carteira com as classes à esquerda e posição de ITSA4 com preço médio, cotação e proventos à direita](docs/screenshots/carteira.png)

| Posição | Como entra na carteira |
| --- | --- |
| Ações, FIIs, ETFs e BDRs | Compras, vendas e eventos alteram a quantidade e o custo. O painel permite revisar o segmento e definir preço manual até voltar à cotação automática. |
| Renda fixa | Relatórios da B3 trazem títulos, valor aplicado, posição, vencimentos e movimentações. Investimentos informados pelo banco aparecem em modo de leitura. |
| Exterior e dólar | Cadastre a posição em moeda estrangeira. O app usa a cotação do dólar para mostrar o valor em reais. |
| Cripto | Consulte os saldos da Binance. Informe o aportado ou solicite o cálculo pelo histórico disponível. Confira os avisos de histórico parcial. |
| Previdência e outros ativos | Use o cadastro manual para registrar valores que não chegaram pelas integrações. |

<details>
<summary><strong>Como a nota de um ativo entra no cálculo do aporte</strong></summary>

Na posição, abra o questionário. Cada **Sim** soma um ponto, cada **Não** tira um ponto e **Pular** deixa o critério sem resposta. A nota representa as respostas de quem usa a carteira. É possível revisá-las e personalizar as perguntas em **Aportar**.

![Questionário de ITSA4 com critérios, respostas e nota calculada](docs/screenshots/questionario.png)

</details>

<a id="aportar"></a>
### Aportar

A simulação distribui dinheiro novo para aproximar a carteira dos pesos escolhidos. Ela não executa ordens nem altera as posições.

1. Em **Metas**, ajuste os percentuais por classe. Os perfis **Conservador**, **Moderado** e **Arrojado** oferecem pontos de partida editáveis.
2. Em **Perguntas**, personalize os critérios de avaliação de ações e FIIs. O modelo de ações também serve para BDRs.
3. Em **Aporte**, informe o valor e clique em **Calcular**. Compare os pesos antes e depois, a distribuição por ativo, as cotas inteiras e a sobra em cada classe.

![Simulação de R$ 2.500 com pesos antes e depois e quantidade de cotas por ativo](docs/screenshots/aportar.png)

No exemplo, **R$ 997,41** vão para FIIs e **R$ 1.502,59** para renda fixa. A primeira parte compra seis cotas de HGLG11 e deixa **R$ 48,09** na classe. A tela identifica valores sem destino quando faltam metas, posições ou ativos elegíveis.

Dentro de uma classe com notas, entram no cálculo os ativos com nota positiva e cotação. Sem avaliações, o cálculo usa pesos iguais entre os ativos cotados. ETFs usam pesos iguais. O valor sugerido considera também quanto já existe em cada posição.

<a id="notas"></a>
### Notas

A linha do tempo reúne compras, vendas e eventos da bolsa. No modo avançado, use os filtros para isolar um tipo de movimento e confira a seção **Pra resolver** se houver operações sem preço ou eventos sem custo.

![Importação de PDF e linha do tempo de compras e vendas por mês](docs/screenshots/notas.png)

- Arraste notas em **PDF no padrão SINACOR** ou use **Escolher arquivo**. Confira os negócios e as taxas rateadas entre os itens.
- Em **Nota à mão**, informe a corretora, o número, as datas, os negócios e as despesas. No avançado, **Operação sem nota** permite registrar uma negociação sem esse documento.
- Use **Evento** para bonificação, desdobramento, grupamento ou mudança de ticker. Esses registros ajudam a reconstruir a quantidade e o custo da posição ao longo do tempo.
- Também é possível trazer negociações pelo relatório da B3 ou pela corretora conectada via Pluggy. Confira as correspondências ao importar a nota de uma operação já registrada.

<a id="proventos"></a>
### Proventos

Clique na barra de um mês para trocar a lista de pagamentos. Selecione um ticker para acompanhar o histórico daquele ativo. Use **Importar da B3** ou **+ Provento** para registrar recebimentos.

![Proventos de dezembro com maiores pagadores, totais dos últimos doze meses e gráfico anual](docs/screenshots/proventos.png)

A lista identifica dividendos, juros sobre capital próprio e rendimentos. No exemplo, dezembro teve **quatro pagamentos**, que somaram **R$ 602,63**. O painel mostra os maiores pagadores e permite comparar o rendimento dos últimos doze meses sobre o valor atual da carteira e sobre o custo de compra.

<a id="ir"></a>
## Imposto de Renda

### Mês a mês

Em **Mais → Imposto de Renda**, escolha o ano e clique em um mês do calendário. As cores distinguem meses pagos, a pagar, sem imposto, com nota pendente e futuros.

![Calendário de apuração com DARF de dezembro, resultado por grupo e prejuízos acumulados](docs/screenshots/imposto.png)

O detalhe reúne vendas, resultado das operações comuns e dos FIIs, prejuízos compensados, IRRF e a DARF calculada pelo app. Se já havia prejuízo antes do histórico importado, use **Prejuízo de antes da B3** para informar o saldo inicial.

Use **Copiar valor** e, depois do pagamento, **Marcar como pago**. Registre a data, o principal e o total desembolsado com eventuais acréscimos. O app acompanha a situação do pagamento e os valores acumulados para meses seguintes.

> A apuração mensal cobre ações, FIIs, ETFs e BDRs na B3. Day trade, cripto e dólar ficam fora desse cálculo. Confira as operações e os documentos da corretora antes de usar os valores.

<a id="declaracao"></a>
### Pré-declaração

Escolha o **ano-calendário**. A barra de progresso indica quantos itens o yield conseguiu montar com os dados disponíveis. Para a declaração de 2026, por exemplo, selecione 2025.

![Pré-declaração com indicadores de preenchimento, rendimentos e bens e direitos](docs/screenshots/declaracao-ir.png)

| Área | O que conferir |
| --- | --- |
| **Bens e Direitos** | Grupo, código, CNPJ, posição nas duas datas de 31 de dezembro e texto da discriminação. |
| **Rendimentos** | Valores isentos ou de tributação exclusiva, separados por tipo e fonte pagadora. |
| **Renda variável** | Resultados mensais da bolsa e pagamentos registrados. |
| **Cadastro** | Empresas, fundos e corretoras. A Posição da B3 ajuda a preencher os emissores. |

<details>
<summary><strong>Como copiar os dados para o programa da declaração</strong></summary>

Abra **Copiar pro programa**. Escolha um item, copie o campo indicado e siga a orientação de onde colá-lo. Avance pelos campos com **Próximo**. Para levar os textos em conjunto, use **Copiar todas as discriminações**.

![Guia de cópia com a fonte pagadora selecionada, o valor e o campo de destino](docs/screenshots/copiar-ir.png)

</details>

A pré-declaração inclui também a renda fixa custodiada na B3 e imóveis e veículos cadastrados em Bens. Conta corrente, poupança, renda fixa fora da B3, exterior, cripto e previdência ficam fora. **100%** se refere aos itens que o app acompanha. A revisão e a entrega da declaração continuam a cargo de quem declara.

<a id="bens"></a>
## Bens

Cadastre imóveis, terrenos, veículos e outros bens em **+ Adicionar bem**. Informe a data e o preço da compra. Registre o valor de mercado com a data da avaliação para acompanhar a variação desde a aquisição.

![Patrimônio com investimentos, bens, saldo devedor de um terreno e próximos vencimentos](docs/screenshots/bens.png)

- **Patrimônio total** combina o valor dos bens, os investimentos e o saldo nas contas e desconta as dívidas dos financiamentos.
- **Financiamento** registra entrada, parcelas, início e saldo devedor. O detalhe distingue o valor de mercado do custo considerado na pré-declaração.
- **Custos e vencimentos** associam categorias de gastos ao bem e permitem cadastrar lembretes anuais, como IPVA, IPTU e seguro. A tela destaca os próximos 60 dias.

<a id="pessoas"></a>
## Pessoas

Quem tem conta de gestor encontra **Pessoas** no menu. Cada cartão mostra a sobra em relação às metas do mês, as categorias que passaram do limite e a última sincronização.

![Três pessoas acompanhadas, com metas, categorias acima do limite e acesso aos dados](docs/screenshots/pessoas.png)

O gestor envia o convite em **Configurações → Acompanhamento**. A pessoa convidada vê o convite no topo do app e pode aceitar ou recusar ali ou em **Configurações → Acompanhamento**. Com o vínculo ativo, **Abrir** permite ao gestor consultar e editar os dados daquela pessoa. A faixa **Vendo como** identifica a conta em uso. Use **Voltar para mim** para sair dessa visualização.

A pessoa acompanhada pode encerrar o acesso em **Acompanhamento → Desvincular**. Para retomar o acompanhamento, é preciso um novo convite.

<a id="ajustes"></a>
## Configurações

Use a busca para chegar direto a um ajuste. Ela também encontra termos ligados ao conteúdo das seções, como “PIN”, “Binance”, “salário” ou “exportar”.

![Configurações com busca, primeiros passos, conta, aparência e fontes de dados](docs/screenshots/configuracoes.png)

| Seção | O que você pode fazer |
| --- | --- |
| **Primeiros passos e Conta** | Refazer a configuração inicial, rever o tour, identificar a conta conectada e sair. |
| **Acompanhamento** | Convidar e gerenciar pessoas, responder a convites ou encerrar o vínculo. |
| **Meus dados** | Baixar uma cópia em JSON ou solicitar a exclusão da própria conta. Se estiver vendo outra pessoa, primeiro volte à sua conta. |
| **Aparência e Abas do menu** | Trocar o tema e escolher quais módulos ficam visíveis. Pelo menos um módulo permanece ativo. |
| **Cotações** | Conferir a última atualização e solicitar uma nova consulta. O app consulta os preços a cada 15 minutos enquanto está aberto. |
| **Privacidade** | Consultar onde os dados são guardados e quais serviços participam das leituras. |
| **Bloqueio do app ou Atualizações** | No navegador e na PWA, configurar o bloqueio por aparelho. No desktop, procurar, instalar e aplicar uma atualização com reinício. |

<a id="conexoes"></a>
### Contas conectadas

![Configuração de Open Finance, sincronização, Binance e identificação das contas importadas](docs/screenshots/contas-conectadas.png)

**Bancos e cartões.** Em **Contas conectadas → Gerenciar**, abra **Passo a passo** e siga os três passos: conecte seus bancos no Pluggy Passport (o antigo Meu Pluggy), crie o acesso via API e cole as chaves. Adicione o banco pelo identificador da conexão (`itemId`), teste a conexão e sincronize. A integração é de leitura e traz contas, saldos, transações e investimentos disponíveis na instituição.

- **Sincronizar agora** busca os dados disponíveis na Pluggy. Marque **Pedir releitura aos bancos** se precisar solicitar uma nova consulta às instituições. A sincronização agendada roda diariamente às 6h de Brasília.
- Em **Transferências entre suas contas**, informe como seu nome aparece nos extratos. O app também procura uma saída e uma entrada de mesmo valor entre contas próprias em até três dias. Para recebimentos da sua empresa, informe o nome ou CNPJ dela.
- Revise as contas quando usar extratos e conexão bancária em conjunto. Apagar uma conta importada também apaga os lançamentos vinculados a ela.

**Binance.** Use uma chave de API com permissão de leitura. A conexão traz os saldos para a carteira. Ao remover a conexão, os saldos deixam de compor o patrimônio e o custo digitado fica guardado.

<a id="arquivos"></a>
### Importar arquivos

| Arquivo | Onde abrir | O que conferir |
| --- | --- | --- |
| OFX de conta ou cartão | **Gastos → Resumo** ou **Lançamentos → Importar extrato** | Instituição, conta e lançamentos reconhecidos. |
| CSV de extrato | **Importar extrato** | Há reconhecimento de formatos do Nubank e Mercado Pago. Em outros layouts, indique as colunas de data, descrição e valor e identifique a conta. |
| XLSX da Área do Investidor da B3 | **Configurações → Importar arquivos** | Negociação, Proventos Recebidos, Movimentação e Posição. É possível selecionar vários arquivos. |
| Nota em PDF | **Investimentos → Notas** | Confira o padrão SINACOR, os negócios e as taxas. |
| CSV de orçamento | **Configurações → Importar arquivos** | Informe o mês em cada linha de receita, despesa ou meta. |

<details>
<summary><strong>Exemplo de orçamento para dois meses</strong></summary>

```csv
mes;tipo;nome;valor
2026-11;receita;Salário;9850,00
2026-11;fixa;Aluguel;2180,00
2026-11;variavel;Mercado;1050,00
2026-12;receita;Salário;9850,00
2026-12;fixa;Aluguel;2180,00
2026-12;meta;Reserva;500,00
```

Use `AAAA-MM` na coluna `mes`. Linhas com o mesmo nome e tipo em meses diferentes são tratadas como recorrentes. Na reimportação, o app pula os itens do orçamento já reconhecidos.

</details>

<a id="renda"></a>
### Renda e orçamento

Em **Fontes de renda**, escolha **CLT**, **PJ**, **MEI** ou **valor fixo**. Para CLT, a prévia considera salário bruto, dependentes e descontos. Para PJ, há campos de pró-labore, impostos e contabilidade. Para MEI, informe o DAS. Se já sabe quanto recebe líquido, use valor fixo. Alterar uma fonte recalcula as entradas vinculadas do mês atual em diante.

---

<a id="arquitetura"></a>
## Arquitetura

A interface é compartilhada entre o navegador, a PWA e o desktop. O cliente usa React, TypeScript e Vite. O Tauri 2 empacota o app de desktop. O Supabase fornece autenticação, Postgres 17 e Edge Functions em Deno.

```text
Navegador e PWA (Vercel) ─┐
                           ├── React ── Supabase Auth
Desktop (Tauri) ───────────┘       ├── Perfis e vínculos com RLS
                                   └── Edge Functions
                                        ├── data ───────────── Postgres
                                        ├── quotes ─────────── Yahoo Finance e Banco Central
                                        ├── pluggy-sync ────── Pluggy
                                        ├── binance ────────── Binance
                                        ├── invite ─────────── Convites
                                        └── delete-account ─── Exclusão de conta
```

- [Navegação](src/ui/routes.ts) define grupos, módulos e a visibilidade dos itens. As [telas](src/pages) consomem os dados e cálculos do [DataProvider](src/state/DataProvider.tsx).
- [Regras de domínio](src/domain) tratam do orçamento, da carteira e dos impostos. Os [importadores](src/import) interpretam os arquivos e os [repositórios](src/db) organizam as leituras e gravações.
- O [cliente remoto](src/cloud/remote.ts) chama a função [data](supabase/functions/data). O servidor verifica a sessão e o acesso à pessoa selecionada. As [migrações](supabase/migrations) definem tabelas, políticas de acesso por linha (RLS) e a rotina de sincronização.
- O [service worker](public/sw.js) mantém os arquivos estáticos da interface em cache. A consulta aos dados da conta depende de conexão. As credenciais das integrações ficam no servidor.

<a id="desenvolvimento"></a>
## Como rodar localmente

Use **Node.js 24** conforme [`.nvmrc`](.nvmrc), **pnpm 10** e **Docker** para o Supabase local. Para o desktop, instale também Rust e os pré-requisitos do Tauri para o sistema operacional.

**1. Prepare o projeto e o Supabase local.** Execute os comandos na raiz do repositório.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
npx -y supabase start
npx -y supabase status
```

**2. Preencha `.env.local`** com a URL da API e a chave pública local indicadas pelo Supabase. O arquivo [`.env.example`](.env.example) contém os nomes esperados pelo Vite.

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=chave_publica_local
```

Use somente a chave pública no cliente. Nunca coloque a chave de serviço, credenciais de bancos ou segredos de assinatura em variáveis `VITE_*`.

**3. Crie uma conta local.** O [cadastro público está fechado](supabase/config.jsonc). Abra o [Studio local](http://127.0.0.1:54323), crie um usuário em **Authentication → Users** e confirme o e-mail na criação. Para testar o fluxo de gestor, marque `is_gestor` no registro correspondente de `public.profiles`.

**4. Inicie as funções e o frontend** em terminais separados.

```bash
# Terminal 1
npx -y supabase functions serve
```

```bash
# Terminal 2
pnpm dev
```

Abra [localhost:1420](http://localhost:1420). Peça o código pelo e-mail da conta local e consulte o [Mailpit](http://127.0.0.1:54324). Reinicie o Vite se tiver alterado o ambiente depois de iniciá-lo.

Para desenvolver no **desktop**, mantenha o Supabase e as funções em execução e use `pnpm tauri dev` no lugar de `pnpm dev`. A [configuração do Tauri](src-tauri/tauri.conf.json) já inicia o Vite na porta 1420.

<a id="testes"></a>
### Testes e build

| Comando na raiz | O que verifica |
| --- | --- |
| `pnpm test` | Suíte Vitest, incluindo regras de domínio, importadores e repositórios. Pode rodar sem Supabase ativo. |
| `pnpm build` | Tipos com TypeScript e build de produção do Vite em `dist/`. |
| `npx -y supabase test db` | [Políticas de acesso e SQL](supabase/tests/rls.test.sql) no banco local. |
| `(cd supabase/functions && npx -y deno test -A)` | Testes das funções com Supabase local e `functions serve` em execução. |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Testes da parte nativa, com o ambiente Rust configurado. |

<a id="deploy"></a>
### Deploy

<details>
<summary><strong>Configurar Supabase, publicar a web e preparar o desktop</strong></summary>

1. Crie o projeto Supabase com Postgres 17. A instalação de referência usa São Paulo. Defina `PROJECT_REF` com o identificador do destino, confira o projeto e aplique as migrações e funções.

   ```bash
   npx -y supabase link --project-ref "$PROJECT_REF"
   npx -y supabase db push
   npx -y supabase functions deploy data quotes binance pluggy-sync invite delete-account
   ```

2. Configure o SMTP de produção e use os [modelos de e-mail](supabase/templates) para convites e login. Mantenha o código de e-mail com **seis dígitos** e inclua `{{ .Token }}` nos modelos de autenticação usados.
3. Crie a primeira conta com e-mail confirmado, atribua `profiles.is_gestor = true` a ela e desative o cadastro público. Configure a URL do site e os redirecionamentos aceitos. Para Google, cadastre o retorno do Supabase no cliente OAuth e habilite o provedor.
4. Confira a conexão das funções com o Postgres em `SUPABASE_DB_URL`. Use conexão direta ou em modo sessão para os bloqueios de sessão. No Vault, configure `project_url` e `service_role_key` conforme a [migração do cron](supabase/migrations/20261221000200_cron.sql). O agendamento usa a chave de serviço no formato JWT.
5. Na Vercel, defina as duas variáveis públicas do Vite antes de gerar o build. O [vercel.json](vercel.json) configura a publicação. Verifique o login, o convite, a aceitação do vínculo e a sincronização na instalação publicada.
6. Para distribuir o desktop, configure as mesmas duas variáveis em **GitHub Actions → Variables**. O [workflow de release](.github/workflows/release.yml) é acionado por tags `v*` e lista os segredos de assinatura, os alvos de macOS e Windows e os arquivos do atualizador.

</details>

## Licença

Distribuído sob a [licença MIT](LICENSE).
