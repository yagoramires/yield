# Etapa 7: Revisão crítica (rodada 1)

- **Alvo:** `docs/superpowers/specs/2026-12-23-aporte-diagrama-design.md`, linhas 1..133 (FeatureRange). Contexto extra: nenhum.
- **Revisores:**

| Revisor | Padrão | Status | Veredito |
|---|---|---|---|
| egm-design | feature-spec-standard | concluído | reprova |
| egm-structural | feature-spec-standard | concluído | reprova |
| egm-style | regras da própria persona | concluído | sem Blocker |

- **Revisores que falharam:** nenhum.
- **Rodada limpa?** Não, há Blocker e Major em aberto.

## Achados consolidados (deduplicados)

### 🔴 Blocker

- **F1: falta a seção de Riscos e Limites** (design-1-1, structural-1-1). O padrão exige riscos, modos de falha e mitigação, e a spec reprova sem isso. Riscos citados:
  - sugestão enviesada por falta de cotação;
  - perfis que mandam dinheiro para classes inexistentes;
  - respostas salvas por ticker, perdidas se o ticker mudar;
  - "gasto" de linha que ainda não foi paga;
  - export seletivo sem as chaves de `meta` (hoje em "Deixado para quem constrói", L126);
  - JSON inválido na `meta`;
  - meta salva para uma `ClassKey` que deixou de existir;
  - entregar 6 coisas num plano só.
  - **Correção:** criar `## Riscos e limites`, com uma linha por risco e sua mitigação.

### 🟡 Major

- **F2: o algoritmo "nível d'água" não está definido, e o ramo "sobra" é código morto** (design-1-2, style-1-repasse; também na etapa 6, item 3).
  - A frase admite pelo menos duas implementações: proporcional à falta, ou nivelar todos pela falta relativa.
  - O ramo "sobra" nunca acontece. Os alvos dos itens com peso somam `T + A`, então a soma das faltas é sempre ≥ `A + Σcurrent` dos itens de peso 0, que é ≥ `A`. *(Conferido pelo orquestrador: a conta fecha.)*
  - **Correção:** definir o algoritmo com pseudocódigo e um exemplo numérico, e tirar o ramo e o teste impossíveis.
- **F3: classe sem cotação recebe aporte a mais** (design-1-3; etapa 5, catalyst 1).
  - **Correção:** usar o custo como valor substituto, ou travar o Calcular, e registrar como risco.
- **F4: ativo novo sem nota fica de fora sem aviso** (design-1-4; etapa 6, item 4).
  - A conta "sim − não" com "pular" favorece quem respondeu pouco.
  - **Correção:** linha "sem nota: fora da sugestão" com link para o questionário, ou nota null valendo peso médio. Decidir sobre o viés de quem pula perguntas.
- **F5: perfis prontos contra a carteira real** (design-1-5; etapa 6, item 11).
  - Os perfis põem meta em classes que o usuário talvez não tenha e zeram ETF, BDR e dólar.
  - **Correção:** ao aplicar um perfil, avisar das classes com meta e sem posição, e das classes com posição e sem meta.
- **F6: o "gasto" dos potes conta linha ainda não paga** (design-1-6; etapa 5, catalyst 3).
  - **Correção:** separar gasto (pago, via `custos().paid`) de comprometido, ou dizer de forma explícita que gasto = planejado + fora do plano.
- **F7: as alternativas só cobrem onde fica a tela** (design-1-7, structural-1-3).
  - As "decisões do Claude" não mostram a opção rejeitada.
  - **Correção:** uma linha "alternativa rejeitada: X, porque Y" para cada uma.
- **F8: a contagem diz 5, mas são 6** (structural-1-2, style-1-1, design-1-8). Aparece em L1, L11 e L120.
- **F9: lista aninhada errada nos Potes** (structural-1-4). As linhas 110 e 111 viram filhas do item "4. Investido", mas valem para a seção inteira.
- **F10: os termos dos passos dos potes não batem com a soma do teste** (style-1-4; etapa 6, item 7). Usar os mesmos identificadores nos passos e na fórmula.
- **F11: "tolerância de 0,01" sem unidade** (style-1-2).
- **F12: "taxa nominal" contra uma fórmula de taxa efetiva** (style-1-3, design-1-12). Escrever "10% a.a. efetiva, sem descontar inflação".
- **F13: o bullet do aporte médio (L93) mistura cinco coisas** (style-1-5, structural-1-6).

### 🟢 Nit

- **F14:** formato inconsistente dentro do Design: parágrafo com rótulo em negrito contra bullet (structural-1-5).
- **F15:** referências a código e URL em formatos misturados (structural-1-7).
- **F16:** a seção Navegação vem depois de quem depende dela (structural-1-8).
- **F17:** metadados soltos no corpo e fatos repetidos em L4/L120 e L9/L121 (structural-1-9, style-1-7).
- **F18:** "bem completo" é um objetivo subjetivo (style-1-6).
- **F19:** "O texto é nosso" aparece 3 vezes (style-1-8).
- **F20:** "cerca de" para listas que são exatas (style-1-9).
- **F21:** "o usuário passou o como" é uma frase opaca (style-1-10).
- **F22:** "editáveis depois" não diz por quem (style-1-11).
- **F23:** saídas vagas no Primeiro milhão, sem o caso do limite de 100 anos (style-1-12).
- **F24:** adjetivos subjetivos e metáforas nas Abordagens (style-1-13).
- **F25:** título "(falharia mesmo funcionando)" e "Rebuild" em inglês (style-1-14).
- **F26:** a rota nova mexe também no union `Route` (`routes.ts:3`), em `App.tsx:85`, no `hint` de MODULES e em `ai/tools.ts` (design-1-9).
- **F27:** a regra da soma não diz que "sugestões + não alocado = aporte" e que a sobra de cotas fica dentro da classe (design-1-10).
- **F28:** respostas salvas por ticker se perdem se o ticker mudar (design-1-11).
- **F29:** a projeção mistura exterior e cripto no patrimônio, mas não no aporte, e precisa do aviso "valores nominais" (design-1-12).
- **F30:** o backup completo (`backup.ts:11`) já leva a `meta`, então basta conferir `BackupExport.tsx` (design-1-13).

## O que os revisores conferiram
- Todas as referências de código citadas batem (design).
- Os % dos perfis e dos potes somam 100.
- A regra "sem migração" funciona com a tabela `meta`.
- `custos()` e `investido()` não contam nada duas vezes entre si.
