<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="Ícone do yield.">
</p>

<h1 align="center">yield<span>.</span></h1>

<p align="center">
  <b>Finanças pessoais na nuvem, no navegador, no celular e no desktop.</b><br>
  Gastos do mês, orçamento, carteira de investimentos e imposto de renda da bolsa,<br>
  com a sua conta e os seus dados protegidos por login.
</p>

<p align="center">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white">
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-PWA-000000?logo=vercel&logoColor=white">
  <img alt="Open Finance" src="https://img.shields.io/badge/Open%20Finance-s%C3%B3%20leitura-c6ff3d">
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-8a8d96">
</p>

> Todas as imagens usam dados inventados. O que mudou em cada versão está no [CHANGELOG](CHANGELOG.md). A versão 1.0 moveu o app do computador para a nuvem; a última versão 100% local (v0.x, SQLite no disco) continua disponível nas [releases](../../releases).

---

## O que é

O yield nasceu para aposentar duas planilhas: uma de controle de investimentos (preço médio, IR, DARF) e outra de orçamento do mês. Agora é um só app, que você abre no **navegador ou no celular (PWA instalável)** e também como **app de desktop** (Tauri, macOS e Windows), sempre com os mesmos dados.

- **Login por e-mail** (código de 6 dígitos) ou **Google**. O cadastro é fechado: só entra quem foi convidado.
- **Modo simples e avançado.** O simples mostra só o essencial (Início, Lançamentos, Orçamento, Assinaturas, Configurações); o avançado libera investimentos, bens e as demais telas. Dá para trocar a qualquer momento.
- **Conta de gestor e Pessoas.** Quem tem conta de gestor convida pessoas e, com o vínculo ativo delas, abre os dados de cada uma (com selo de quem editou). Cada pessoa vê só os próprios dados.
- **Open Finance só leitura** (Pluggy) e saldos da **Binance** (chave só de leitura), sincronizados no servidor.

Dos serviços externos, saem do servidor apenas as **cotações** (Yahoo Finance), a série do **CDI** (Banco Central) e as leituras de **bancos** e **Binance**, se você ligar.

## O que ele faz

### 💸 Últimos gastos

| | |
|---|---|
| **Resumo** | gasto, entradas, quanto sobrou e o **orçamento do mês com a projeção** "no ritmo atual fecha em…"; **saldo nas contas** e a fatura do cartão (pela Pluggy); o que mais mudou contra o mês anterior; gasto acumulado dia a dia; categorias com a barra do orçamento; últimos 6 meses com o traço do planejado (clicar num mês troca o resumo); maiores gastos e próximas cobranças. |
| **Lançamentos** | Conta e cartão juntos, um cartão por dia, com o nome do lugar limpo ("Pix enviado · Padaria Sol") e a conta curta. Faixa de categorias para filtrar, total do que está filtrado e grade de categorias com ícones para trocar a de uma compra — ou criar a regra "sempre categorizar *X* como *Y*". |
| **Assinaturas** | Detecta cobranças que se repetem todo mês ou todo ano e avisa quando o preço sobe. Próximas cobranças, o peso de cada uma no total do mês e exclusão com confirmação. Parcelas não entram. |
| **Categorias** | Grade com o gasto do mês, a variação contra o mês anterior e a barra do orçamento; ícone e cor escolhidos por você; regras com prévia ("pegaria 17 compras") e sugestões a partir do que você categoriza à mão; apagar uma categoria move as compras e regras para outra. Pagamento de fatura, transferência e investimento não contam como gasto. |

As transações chegam de dois jeitos:

- **Open Finance (Pluggy + Meu Pluggy)**, de graça para uso pessoal, **somente leitura**;
- **extratos** OFX (Bradesco, Itaú, BB, Inter…) e CSV de qualquer banco ou cartão (Nubank e Mercado Pago reconhecidos sozinhos; nos outros você escolhe as colunas de data, descrição e valor). Importar o mesmo arquivo de novo não duplica nada.

<p align="center">
  <img src="docs/screenshots/resumo-gastos.png" width="860" alt="Resumo de gastos com insights do mês, saldo nas contas e o que mais mudou">
</p>

<p align="center">
  <img src="docs/screenshots/lancamentos.png" width="860" alt="Lançamentos por dia com faixa de categorias">
</p>

<p align="center">
  <img src="docs/screenshots/categorias.png" width="860" alt="Categorias em grade com orçamento e regras">
</p>

### 🗓️ Orçamento mensal

| | |
|---|---|
| **Mês atual** | No jeito de uma planilha de controle, em blocos: **O que eu ganho**, **Custos**, **Investimentos** e **Parcelas**, com os números do mês no topo (entradas, fixos + parcelas, variáveis, investido e a sobra do que já saiu) e os insights do Assistente. |
| **Custos** | Abas **Fixos** e **Variáveis** com o total, a proporção entre os dois e cada categoria com ícone, barra e a lista de gastos. Nos fixos, o que está no plano (com "pago ✓" quando o lançamento aparece) e o que saiu fora dele. Os gastos vêm dos lançamentos, sem digitar, e parcelas, assinaturas e contas pagas pelo banco não contam duas vezes. |
| **Metas** | Quanto investir, um limite para os variáveis e uma meta por categoria, com a média dos últimos 3 meses ao lado. Valem do mês em diante, sem mudar os anteriores. |
| **Entradas e investido** | O salário das fontes de renda entra sozinho em todo mês novo; o que entrou de terceiros (Pix, TED) também aparece, sem as transferências entre contas suas. O investido sai dos lançamentos para a categoria Investimento ou uma reserva sua, e o cartão **Reserva** mostra o saldo dela no banco. |
| **Meses** | Criar o mês seguinte com as linhas recorrentes e as parcelas avançando sozinhas (e sumindo depois da última), trazer o plano do mês anterior para um mês vazio e excluir um mês. |
| **Automático** | O mês novo nasce do anterior; assinaturas, parcelas em aberto e financiamentos detectados entram sozinhos, e a parcela quitada no cartão sai. O que você apagar não volta. |
| **Fontes de renda** | Salário **CLT** (INSS e IRRF de 2026, com a isenção até R$ 5 mil, dependentes e outros descontos), **PJ** (pró-labore, IRPJ, INSS, contabilidade), **MEI** (DAS fixo) ou valor fixo; mudar uma fonte atualiza este mês e os próximos. |
| **Importação** | Lê um CSV simples (`mes;tipo;nome;valor`, com exemplo na tela) com o orçamento de vários meses, sem duplicar ao reimportar. |

<p align="center">
  <img src="docs/screenshots/orcamento.png" width="860" alt="Orçamento do mês em blocos: entradas, custos fixos e variáveis com metas, investimentos e parcelas">
</p>

### 📈 Investimentos

| | |
|---|---|
| **Resumo** | patrimônio (com o que saiu do seu bolso, se você reinveste os proventos), resultado, proventos (com o rendimento sobre o custo) e imposto; **onde está seu dinheiro** (bolsa, renda fixa, exterior, cripto e dólar); **quanto da sua renda passiva já cobre o gasto médio**; **rentabilidade em 12 meses contra o CDI e o Ibovespa**; aportado × valor de hoje; classes com o ganho de cada uma; proventos por mês (clicar abre Proventos filtrado); maiores posições. |
| **Carteira** | Classes à esquerda (com peso, total e resultado) e as posições da classe à direita, todas no mesmo formato. **Renda fixa da B3** (Tesouro, CDB, LCI/LCA…) com aplicado, valor de hoje e rendimento de cada título; **cripto da Binance** (saldos lidos com uma chave só de leitura, com o aportado que você informa); **ações do exterior** por ticker e quantidade, convertidas pelo dólar do dia; **investimentos do banco** que a Pluggy informa (RDB, caixinhas, fundos, CDB), só leitura; e ativos manuais. |
| **Notas** | Compras e vendas **importadas do relatório de Negociação da B3**, notas de corretagem digitadas ou **lidas do PDF no padrão SINACOR** (Clear, XP, Rico e outras) (com taxas rateadas), e eventos corporativos (bonificação, desdobramento, grupamento, troca de ticker). |
| **Proventos** | Dividendos, JCP, rendimentos e juros da renda fixa (importados da B3 ou à mão), com 12 meses, ano contra ano, rendimento sobre o custo, gráfico de 24 meses que filtra a lista, ranking por ativo e totais por ano. |
| **Imposto** | Apuração mensal de renda variável: isenção de R$ 20 mil para ações, prejuízo a compensar (comum e FII), IRRF, DARF (código 6015) com vencimento em dia útil e acompanhamento do que foi pago. |
| **Declaração IR** | Tudo o que vai na declaração sobre a bolsa, pronto para copiar campo a campo: **Bens e Direitos** (grupo/código, CNPJ, situação nos dois 31/12 e a discriminação pronta), **Rendimentos** isentos e de tributação exclusiva por fonte pagadora, **Renda variável** mês a mês e o cadastro de empresas e corretoras (empresas e fundos preenchidos pela Posição da B3). |

<p align="center">
  <img src="docs/screenshots/resumo-investimentos.png" width="860" alt="Resumo de investimentos com renda passiva e classes">
</p>

<p align="center">
  <img src="docs/screenshots/declaracao-ir.png" width="860" alt="Declaração de IR: bens e direitos com a discriminação pronta para copiar">
</p>


## Arquitetura

```
 Navegador / PWA (Vercel)  ─┐
 App desktop (Tauri)       ─┴─►  Supabase
                                  ├─ Auth: código por e-mail e Google, cadastro fechado
                                  ├─ Postgres 17 com RLS em todas as tabelas
                                  └─ Edge Functions (Deno)
                                       data          repositórios e regras de negócio
                                       quotes        cotações e CDI
                                       binance       saldos da Binance
                                       pluggy-sync   Open Finance (também por cron)
                                       invite        convites (gestor)
                                       delete-account
```

- **O navegador nunca manda SQL.** O front (React + Vite + TypeScript) chama a função `data`, que roda os repositórios no servidor, valida o JWT de quem entrou e confere o vínculo gestor/pessoa antes de tocar nos dados.
- **RLS** em todas as tabelas: cada usuário só lê e escreve as próprias linhas; o gestor só vê as pessoas com vínculo ativo. Os testes ficam em `supabase/tests/rls.test.sql`.
- **Segredos** (chaves da Pluggy e da Binance) ficam só no servidor; o app guarda apenas a chave anon (publishable) do Supabase.
- **PWA**: o service worker guarda só o shell estático (`index.html` e `/assets`); nenhum dado fica em cache. A Vercel serve o build estático (`vercel.json`).

## Como rodar localmente

Precisa de Node (veja `.nvmrc`), pnpm, Docker e, para o desktop, Rust.

```bash
npx -y supabase start                 # Postgres, Auth e Studio locais; mostra a URL e a chave anon
npx -y supabase functions serve       # em outro terminal: as Edge Functions
cp .env.example .env.local            # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
pnpm install
pnpm dev                              # http://localhost:5173
```

O Supabase local entrega os e-mails de login no Mailpit (porta 54324). Para o app de desktop: `pnpm tauri dev`.

### Testes

```bash
pnpm test                             # vitest (não precisa do Supabase)
npx -y supabase test db               # RLS e SQL (supabase/tests), com o Supabase local no ar
cd supabase/functions && npx -y deno test -A   # todas as Edge Functions, com `supabase start` e `functions serve` rodando
```

## Deploy (produção)

Checklist, na ordem:

1. Criar o projeto no Supabase na região **São Paulo (sa-east-1)**, Postgres 17 (plano Free).
2. `npx -y supabase link --project-ref <ref>`, `npx -y supabase db push` e `npx -y supabase functions deploy data quotes binance pluggy-sync invite delete-account`.
3. Configurar **SMTP próprio** (ex.: Resend) em Authentication › Emails. O SMTP embutido só entrega para membros do time do Supabase, com limite baixo por hora: convites e códigos não chegariam à família.
4. Nos templates de e-mail **Magic Link**, **Invite user** e **Confirm signup**, incluir `{{ .Token }}` (o código de 6 dígitos) e usar os de `supabase/templates`; ou desligar o "Confirm email". Em Sign In / Providers › Email, **Email OTP length = 6** (projeto novo vem com 8 e o app só aceita 6).
5. Criar a **conta do gestor** em Authentication › Users › **Add user › Create new user** (com o seu e-mail e **Auto Confirm User** marcado; não use "Send invitation"), **antes** de desligar o cadastro. Depois, marcar `profiles.is_gestor = true` para ela.
6. Em Authentication, **desligar o cadastro público** ("Allow new users to sign up").
7. Em Authentication › URL Configuration: **Site URL** = o domínio da Vercel (ex.: `https://yield.vercel.app`) e o mesmo domínio em **Redirect URLs** (o link do convite e o Google voltam para ele).
8. Ativar o **Google OAuth** (Authentication › Providers), com a callback do Supabase cadastrada no Google Cloud.
9. No Vault, criar os segredos `project_url` e `service_role_key` (a chave **service_role legada**, em JWT, e não a `sb_secret_`), usados pelo cron do `pluggy-sync`.
10. `SUPABASE_DB_URL` das funções deve ser a conexão **direta ou em modo sessão** (os advisory locks não funcionam no pooler de transação, porta 6543).
11. Na Vercel, definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` e publicar.
12. No GitHub (Settings › Secrets and variables › Actions › **Variables**), criar as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`: o build do app de mesa (Release) as embute. Sem elas o app abre só com o aviso "Configuração ausente".
13. Antes do merge, criar a tag `v0.10.0-local` (última versão local).
14. Importar os dados antigos com `scripts/import-local/import.ts`, **antes de conectar a Pluggy**: o script recusa um dono que já tem transações (a sincronização cria as dela). O `OWNER_ID` é o **User UID** da conta em Authentication › Users.
15. Depois do deploy, testar o **Google com um convidado que ainda não entrou no app**, com o cadastro desligado: o login tem que cair na conta convidada (vinculação de identidade pelo mesmo e-mail), não em "cadastro fechado".
16. Depois de 8 dias, conferir se o projeto Free não foi pausado por inatividade.

## Roadmap

- [x] **Investimentos.** Carteira, notas, proventos, imposto e importação da B3.
- [x] **Últimos gastos.** Open Finance só leitura, extratos, categorias, assinaturas e resumos.
- [x] **Orçamento mensal.** Plano do mês, metas, reserva, recorrentes e parcelas.
- [x] **Nuvem (1.0).** Login, Supabase, PWA, modo simples/avançado e conta de gestor.
- [ ] Planejamento (simulações) e milhas.

## Licença

[MIT](LICENSE).
