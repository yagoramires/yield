# Etapa 5: Zoom Out inicial

Alvo: `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md` (arquivo inteiro). Contexto extra: nenhum.

## Zoom Out (egm-zoom-out, padrão zoom-out-standard)

**Veredito:** aprova com ressalvas. Não achou Blocker.

Afirmações do documento conferidas no código, todas batem:
- `ClassKey`, `carteiraClasses` e `missingQuotes` existem.
- `carteira.metas_segmento` está em `repo.ts:253`.
- `investedByMonth` é custo acumulado.
- A série do gráfico está em `ResumoInvestimentos.tsx:78-81`.
- `custos()` e `investido()` estão onde o documento diz.

### 1. Major: os potes duplicam as Metas que o Orçamento já tem
- **Onde:** Objetivos, item 6; Design §6.
- **O problema:** `src/pages/orcamento/Metas.tsx` já tem meta em R$ por categoria, "Investir no mês" (`GOAL_INVESTIR`), o limite dos variáveis (`GOAL_VARIAVEIS`) e a divisão fixo/variável. A spec não cita nada disso. Os potes criam um segundo plano na mesma tela, que pode contradizer o primeiro.
- **O que fazer:** decidir como os potes se relacionam com as metas. A opção mínima é o pote ser só um agrupamento de categorias. Também dá para derivar `liberdade` de `GOAL_INVESTIR`. Se os dois planos ficarem independentes, escrever o motivo. É o item mais longe do tema da spec e o candidato natural a sair.

### 2. Major: "Investir no mês" já existe e não é usado
- **Onde:** §2 (`carteira.ultimo_aporte`) e §5 (aporte médio).
- **O problema:** o usuário já declara quanto quer investir por mês (`GOAL_INVESTIR`), e o Orçamento mede o investido real (`investido().realCents`). Mesmo assim a spec cria uma chave nova e estima o aporte por uma série de custo que deixa exterior e cripto de fora.
- **O que fazer:** usar "Investir no mês" como padrão do campo de aporte e da projeção. Sem essa meta, usar a média de `investido().realCents` ou a série de custo. Isso pode dispensar `carteira.ultimo_aporte`.

### 3. Major: o editor de metas por classe reinventa o de segmento, com outra regra
- **Onde:** §1.
- **O problema:** `Segmentos.tsx` já tem lista de %, soma ao vivo e gravação em `meta`. `segmentSlices` já calcula `gapCents`. A spec manda travar o Salvar em 100%, enquanto Segmentos aceita qualquer soma e só avisa. Ficam dois editores no mesmo módulo, com regras diferentes.
- **O que fazer:** citar Segmentos como padrão, ou extrair um editor comum, e alinhar a regra da soma (ou dizer que a diferença é de propósito). Carregar `metas_classe` pelo mesmo caminho do `segmentTargets` no `Dataset`.

### 4. Nit: a contagem não bate
O título e a seção "Decidido pelo usuário" falam em 5 itens, mas há 6 objetivos. Corrigir, ou dizer que metas por classe é pré-requisito do aporte.

### 5. Nit: `Pergunta.criterio` não tem uso
Nada lê esse campo. Tirar, ou dizer para que serve.

### 6. Nit: detalhe de implementação demais
Assinaturas, nomes de função e a fórmula da taxa mensal pertencem ao plano. Manter só as regras que dá para observar: soma exata, ninguém passa do alvo, peso 0 não recebe, juros compostos mensais.

### 7. Nit: argumento fraco para a abordagem C
"A Carteira tem 247 linhas" não justifica uma rota nova. O argumento forte (uma porta só para o fluxo do mês) já está escrito. Não muda a decisão.

### Sem achados
- Otimização prematura.
- Perfil de investidor.
- Diagrama de notas (as perguntas editáveis foram pedidas).
- Onde fica a lógica pura.
- Backup completo: copia a tabela `meta` inteira.

`BackupExport.tsx` não referencia `meta`. O export seletivo precisa ser conferido, como a spec já pede.

## Inventive Catalyst (egm-inventive-catalyst, modo REVIEW)

Ressalva do revisor: a spec cita `ResumoInvestimentos.tsx`, e o caminho certo é `src/pages/ResumoInvestimentos.tsx`. As linhas 78-81 conferem. No geral a arquitetura está equilibrada. Achou quatro perdas aceitas que dá para evitar:

### 1. Major: ativo sem cotação valendo 0 empurra aporte para a classe errada
- **Onde:** §2, "Sem cotação", nível 1.
- **O problema:** a classe parece menor do que é, a falta dela cresce, e o aporte a mais cai nos outros ativos da classe.
- **Proposta (reserva preparada antes):** dentro do `fillGaps`, usar `costCents` como valor substituto quando falta cotação, com o rótulo "valor pelo custo".
- **Custo:** o custo pode estar velho, e passa a existir uma segunda regra de valor, diferente da que a Carteira mostra. Precisa de teste e de rótulo claro.

### 2. Major: o aporte médio deixa exterior e cripto de fora sem necessidade
- **Onde:** §5.
- **Proposta (medir onde o dinheiro passa):** usar a média de 12 meses de `investido().realCents`, que mede o dinheiro saindo do banco para qualquer investimento. Fica a série bolsa + renda fixa para quando não há lançamentos bancários. O card mostra qual fonte usou.
- **Custo:** depende de banco conectado e lançamentos bem categorizados. Passam a existir duas medidas de aporte que podem discordar.

### 3. Nit: linha planejada não paga conta como gasto
- **Onde:** §6, item 1.
- **Proposta:** usar `custos().paid` para separar "gasto" (pago) de "comprometido" (não pago).
- **Custo:** uma coluna a mais, risco de "comprometido" ser lido como dinheiro livre, e cuidado com o caso `waiting`.

### 4. Nit: a sobra das cotas fica parada
- **Onde:** §2, nível 2.
- **Proposta:** uma segunda passada que distribui a sobra, cota a cota, para o ativo com maior falta cuja cotação caiba no que sobrou.
- **Custo:** um laço a mais, e um ativo pode passar um pouco do alvo. Isso vira uma exceção escrita à regra "ninguém passa do alvo".

Conferidos, e **não** são falsos meios-termos:
- Nunca vender.
- O "não alocado".
- ETF com peso igual.
- Respostas que ficam soltas quando a pergunta é removida.
- O limite de 100 anos.

Resultado: há falso meio-termo (itens 1 e 2).
